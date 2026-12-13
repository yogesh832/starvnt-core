import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { externalConn, adminConn } from '../src/db/index.js';
import { ExternalUser } from '../src/external/models/ExternalUser.js';
import { ExternalSession } from '../src/external/models/ExternalSession.js';
import { AdminUser } from '../src/admin/models/AdminUser.js';
import { AdminSession } from '../src/admin/models/AdminSession.js';
import { signExternalAccessToken } from '../src/external/utils/tokens.js';
import { signAdminAccessToken } from '../src/admin/utils/tokens.js';
import { publicOffersRoutes, customerOffersRoutes, adminOffersRoutes } from '../src/offers/routes.js';
import { WeddingOfferCampaign, WeddingOfferRegistration, CAMPAIGN, TERMS_VERSION, BENEFITS, ready } from '../src/offers/models.js';
let mongo, app, manager, reader, forbidden;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await Promise.all([externalConn.openUri(mongo.getUri('offers')), adminConn.openUri(mongo.getUri('offers_admin'))]);
  await ready();
  app = express(); app.use(express.json());
  app.use('/public', publicOffersRoutes); app.use('/customer', customerOffersRoutes); app.use('/admin', adminOffersRoutes);
  manager = await staff(['financeCoupons.read', 'financeCoupons.manage']); reader = await staff(['financeCoupons.read']); forbidden = await staff([]);
}, { timeout: 120000 });
after(async () => { await Promise.all([externalConn.close(), adminConn.close()]); await mongo?.stop(); });
async function customer(accountType = 'CUSTOMER') {
  const user = await ExternalUser.create({ fullName: 'Offers QA Customer', email: `${randomUUID()}@example.test`, accountType });
  const session = await ExternalSession.create({ user: user._id, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3600000) });
  return { user, token: signExternalAccessToken(user, session._id) };
}
async function staff(permissions) {
  const user = await AdminUser.create({ fullName: 'Offers QA Staff', email: `${randomUUID()}@example.test`, passwordHash: 'test-only', permissions });
  const session = await AdminSession.create({ admin: user._id, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3600000) });
  return { user, token: signAdminAccessToken(user, session._id) };
}
const auth = identity => ({ Authorization: `Bearer ${identity.token}` });
const consent = { acceptedTerms: true, termsVersion: TERMS_VERSION };
async function register(identity) { return (await request(app).post('/customer/register').set(auth(identity)).send(consent).expect(201)).body.registration; }
const verify = (code, revision = 0) => request(app).post(`/admin/${code}/verify`).set(auth(manager)).send({ revision, officeVisitConfirmed: true, identityConfirmed: true, notes: 'Customer physically present; identity and eligibility checked.' });
const reward = benefit => ({ revision: 1, benefit, eligibilityConfirmed: true, serviceScope: 'Selected wedding services in the written quotation only.', conditions: 'Written package inclusions, exclusions and taxes confirmed with customer.', reason: 'Office approved eligible reward', validUntil: new Date(Date.now() + 86400000).toISOString(), discountPercent: 40, destination: 'Puri', provider: 'Verified finance provider', approvalReference: 'QA-VERIFIED-123' });

test('public catalogue exposes all six conditional benefits, local terms and office-only redemption', async () => {
  const result = await request(app).get('/public/campaign').expect(200);
  assert.equal(result.body.benefits.length, 6); assert.equal(result.body.redemption, 'OFFICE_ONLY');
  assert.equal(result.body.termsUrl, 'https://starvnt.com/offers#campaign-terms');
  assert.match(result.body.office, /700133/); assert.doesNotMatch(JSON.stringify(result.body), /invitation|customer|audit/i);
});
test('Customer authentication, terms version and body ownership enforced', async () => {
  await request(app).post('/customer/register').send(consent).expect(401);
  await request(app).post('/customer/register').set(auth(await customer('VENDOR'))).send(consent).expect(403);
  const identity = await customer();
  for (const body of [{}, { ...consent, acceptedTerms: false }, { ...consent, termsVersion: 'old' }, { ...consent, customer: manager.user._id }, { ...consent, reward: { discountPercent: 100 } }]) await request(app).post('/customer/register').set(auth(identity)).send(body).expect(400);
  await request(app).post('/customer/register').set(auth(manager)).send(consent).expect(401);
});
test('concurrent/retried registration returns one durable Coupon ID with no reward; other customers cannot read it', async () => {
  const identity = await customer();
  const results = await Promise.all(Array.from({ length: 8 }, () => request(app).post('/customer/register').set(auth(identity)).send(consent)));
  assert.ok(results.every(r => [200, 201].includes(r.status)));
  assert.equal(new Set(results.map(r => r.body.registration.code)).size, 1);
  assert.equal(await WeddingOfferRegistration.countDocuments({ customer: identity.user._id }), 1);
  const receipt = (await request(app).get('/customer').set(auth(identity)).expect(200)).body.registration;
  assert.match(receipt.code, /^SV-WED-[0-9A-F]{16}$/); assert.equal(receipt.status, 'REGISTERED'); assert.equal(receipt.reward, null);
  assert.equal((await request(app).get('/customer').set(auth(await customer())).expect(200)).body.registration, null);
  assert.match((await request(app).get('/customer').set(auth(identity))).headers['cache-control'], /no-store/);
});
test('only authorized staff can view or operate office coupons; exact search and paging are bounded', async () => {
  const identity = await customer(), receipt = await register(identity);
  await request(app).get('/admin').expect(401); await request(app).get('/admin').set(auth(identity)).expect(401); await request(app).get('/admin').set(auth(forbidden)).expect(403);
  const result = await request(app).get(`/admin?code=${receipt.code.toLowerCase()}`).set(auth(reader)).expect(200);
  assert.equal(result.body.items.length, 1); assert.equal(result.body.items[0].customer.fullName, 'Offers QA Customer');
  await request(app).post(`/admin/${receipt.code}/verify`).set(auth(reader)).send({}).expect(403);
  await request(app).get('/admin?code=%7B%22%24ne%22%3Anull%7D').set(auth(reader)).expect(200).then(r => assert.equal(r.body.items.length, 0));
});
test('office verification cannot be skipped or repeated and requires physical and identity checks', async () => {
  const receipt = await register(await customer());
  await request(app).post(`/admin/${receipt.code}/redeem`).set(auth(manager)).send(reward('package')).expect(409);
  await request(app).post(`/admin/${receipt.code}/verify`).set(auth(manager)).send({ revision: 0, identityConfirmed: true, notes: 'No physical visit' }).expect(400);
  await verify(receipt.code).expect(200); await verify(receipt.code).expect(409);
  const doc = await WeddingOfferRegistration.findOne({ code: receipt.code });
  assert.equal(doc.status, 'VERIFIED'); assert.equal(doc.reward, null); assert.equal(doc.audit.length, 2); assert.equal(String(doc.verification.actor), String(manager.user._id));
});
for (const benefit of BENEFITS) test(`${benefit.id}: verified office reward is saved, audited and displayed only to its Customer`, async () => {
  const identity = await customer(), receipt = await register(identity);
  await verify(receipt.code).expect(200);
  const payload = reward(benefit.id);
  const results = await Promise.all([0, 1].map(() => request(app).post(`/admin/${receipt.code}/redeem`).set(auth(manager)).send(payload)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const saved = (await request(app).get('/customer').set(auth(identity)).expect(200)).body.registration;
  assert.equal(saved.status, 'REDEEMED'); assert.equal(saved.reward.benefit, benefit.id); assert.equal(saved.reward.actor, undefined);
  assert.equal((await WeddingOfferRegistration.findOne({ code: receipt.code })).audit.length, 3);
});
test('reward validation rejects inflated discounts, absent scope/approval, invalid destinations, expired validity and stale revisions', async () => {
  const receipt = await register(await customer()); await verify(receipt.code).expect(200);
  for (const patch of [{ benefit: 'unknown' }, { serviceScope: 'x' }, { conditions: '' }, { eligibilityConfirmed: false }, { discountPercent: 51 }, { discountPercent: 29 }, { benefit: 'lucky-coupon', discountPercent: 101 }, { benefit: 'honeymoon', destination: 'Maldives' }, { benefit: 'emi', provider: '' }, { benefit: 'emi', approvalReference: '' }, { validUntil: '2020-01-01' }, { validUntil: 'not-a-date' }]) await request(app).post(`/admin/${receipt.code}/redeem`).set(auth(manager)).send({ ...reward('package'), ...patch }).expect(400);
  await request(app).post(`/admin/${receipt.code}/redeem`).set(auth(manager)).send({ ...reward('package'), revision: 0 }).expect(409);
  await request(app).post(`/admin/${receipt.code}/redeem`).set(auth(manager)).send({ ...reward('lucky-coupon'), discountPercent: 100 }).expect(200);
});
test('staff can pause new registrations without losing existing Customer coupons; settings use revision checks and audit', async () => {
  const identity = await customer(), receipt = await register(identity);
  const settings = (await request(app).get('/admin').set(auth(manager))).body.campaign;
  await request(app).patch('/admin/campaign').set(auth(reader)).send({}).expect(403);
  await request(app).patch('/admin/campaign').set(auth(manager)).send({ revision: settings.revision, registrationOpen: false, reason: 'Pause for availability review' }).expect(200);
  await request(app).post('/customer/register').set(auth(await customer())).send(consent).expect(409);
  const replay = await request(app).post('/customer/register').set(auth(identity)).send(consent).expect(200); assert.equal(replay.body.registration.code, receipt.code);
  await request(app).patch('/admin/campaign').set(auth(manager)).send({ revision: settings.revision, registrationOpen: true, reason: 'Stale setting must fail' }).expect(409);
  const doc = await WeddingOfferCampaign.findOne({ key: CAMPAIGN }); assert.equal(doc.audit.at(-1).action, 'REGISTRATION_SETTING');
});
