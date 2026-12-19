import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { adminConn, externalConn } from '../src/db/index.js';
import registry from '../src/admin/routes/availability.routes.js';
import externalBookings from '../src/external/routes/externalBookings.routes.js';
import { jsonErrorHandler } from '../src/customer/utils/http.js';
import { requireExternalAuth, requireAccountType } from '../src/external/middleware/requireExternalAuth.js';
import { VendorOrganization } from '../src/external/models/VendorOrganization.js';
import { VendorBlockout } from '../src/external/models/VendorBlockout.js';
import { ExternalUser } from '../src/external/models/ExternalUser.js';
import { ExternalSession } from '../src/external/models/ExternalSession.js';
import { AdminUser } from '../src/admin/models/AdminUser.js';
import { AdminSession } from '../src/admin/models/AdminSession.js';
import { AdminAuditLog } from '../src/admin/models/AdminAuditLog.js';
import { signExternalAccessToken } from '../src/external/utils/tokens.js';
import { signAdminAccessToken } from '../src/admin/utils/tokens.js';
import { CoreBooking } from '../src/admin/models/CoreBooking.js';
import { v2 as cloudinary } from 'cloudinary';

let mongo, app, vendor, vendorToken, restricted, full, editor, noAccess;
const path = '/admin/external-bookings';
const auth = token => ({ Authorization: `Bearer ${token}` });
const key = () => crypto.randomUUID();
before(async () => {
  mongo = await MongoMemoryServer.create();
  await Promise.all([externalConn.openUri(mongo.getUri('external_registry')), adminConn.openUri(mongo.getUri('external_registry_admin'))]);
  app = express(); app.use(express.json()); app.use('/admin', registry);
  app.use('/vendor', requireExternalAuth, requireAccountType('VENDOR'), (req, res, next) => { req.vendorId = req.externalUser.vendorOrganization; next(); }, externalBookings);
  app.use(jsonErrorHandler);
  const user = await ExternalUser.create({ fullName: 'Synthetic partner', email: 'registry-partner@example.test', accountType: 'VENDOR' });
  vendor = await VendorOrganization.create({ owner: user._id, businessName: 'Registry QA Photo Firm', category: 'Photography', location: 'Kolkata' });
  user.vendorOrganization = vendor._id; await user.save();
  const session = await ExternalSession.create({ user: user._id, refreshTokenHash: key(), expiresAt: new Date(Date.now() + 3600000) }); vendorToken = signExternalAccessToken(user, session._id);
  async function staff(permissions) {
    const admin = await AdminUser.create({ fullName: 'Registry QA Staff', email: `${key()}@example.test`, passwordHash: 'synthetic', permissions });
    const session = await AdminSession.create({ admin: admin._id, refreshTokenHash: key(), expiresAt: new Date(Date.now() + 3600000) });
    return signAdminAccessToken(admin, session._id);
  }
  restricted = await staff(['vendors.read']); full = await staff(['vendors.read', 'availability.personal.read', 'payments.read']); editor = await staff(['vendors.read', 'vendors.update']); noAccess = await staff([]);
  await Promise.all(Object.values(externalConn.models).map(model => model.init()));
}, { timeout: 120000 });
after(async () => { await Promise.all([externalConn.close(), adminConn.close()]); await mongo?.stop(); });
function input(overrides = {}) {
  return { date: '2027-06-12', endDate: '2027-06-12', startTime: '10:00', endTime: '12:00', allDay: false, timezone: 'Asia/Kolkata', scope: 'BUSINESS', reason: 'Synthetic external enquiry', idempotencyKey: key(),
    external: { customerName: 'Private Client', customerPhone: '+919876543210', customerEmail: 'private@example.test', eventType: 'Wedding', location: 'Private venue street', venueName: 'Private Venue', notes: 'Private logistics', reference: 'PRIVATE-REFERENCE' },
    serviceLocation: { city: 'Kolkata', locality: 'Private lane', coordinates: { lat: 22.57, lng: 88.36 } },
    externalBooking: { acquisitionChannel: 'GOOGLE', lifecycle: 'ENQUIRY', totalAmount: 70000, agreedAdvance: 15000, eventName: 'Private Client Wedding', guestCount: 100, lineItems: [{ name: 'Custom coverage', quantity: 1, unitPrice: 70000 }], allocations: [], buffers: {} }, ...overrides };
}
async function create(body = input()) { return (await request(app).post('/vendor').set(auth(vendorToken)).send(body).expect(201)).body.booking; }
test('real Partner save reflects in one admin record without creating a Core booking, even on retry', async () => {
  const body = input(), first = await create(body), replay = await create(body);
  assert.equal(first._id, replay._id); assert.equal(await VendorBlockout.countDocuments({ idempotencyKey: body.idempotencyKey }), 1);
  const result = await request(app).get(`${path}?vendor=${vendor._id}&source=GOOGLE`).set(auth(full)).expect(200);
  assert.ok(result.body.records.some(row => row._id === first._id)); assert.equal(await CoreBooking.countDocuments(), 0);
  const detail = await request(app).get(`${path}/${first._id}`).set(auth(full)).expect(200);
  assert.equal(detail.body.booking.external.customerName, 'Private Client'); assert.equal(detail.body.booking.financials.verification, 'VENDOR_REPORTED');
  assert.equal(detail.body.booking.capacityReserved, false); assert.equal(detail.body.booking.verificationStatus, 'REPORTED');
  assert.doesNotMatch(JSON.stringify(detail.body), /requestHash/);
  assert.ok(await AdminAuditLog.exists({ action: 'EXTERNAL_BOOKING_PRIVATE_DETAIL_READ', targetId: first._id }));
});
test('unauthenticated, Partner tokens and staff without vendors.read cannot access the registry', async () => {
  await request(app).get(path).expect(401); await request(app).get(path).set(auth(vendorToken)).expect(401); await request(app).get(path).set(auth(noAccess)).expect(403);
});
test('restricted staff cannot receive PII, money, private documents, history or storage identifiers', async () => {
  const row = await create();
  for (const url of [path, `${path}/${row._id}`]) {
    const result = await request(app).get(url).set(auth(restricted)).expect(200);
    assert.equal(result.headers['cache-control'], 'private, no-store');
    assert.doesNotMatch(JSON.stringify(result.body), /Private Client|Private venue|private@example|9876543210|PRIVATE-REFERENCE|Private logistics|70000|15000|requestHash|publicId/);
    assert.equal(result.body.personalDataVisible, false); assert.equal(result.body.financialDataVisible, false);
  }
});
test('filters are exact or escaped, event range includes overnight spans, malformed query is rejected', async () => {
  await create(input({ date: '2027-07-01', endDate: '2027-07-02', startTime: '22:00', endTime: '02:00' }));
  const result = await request(app).get(`${path}?from=2027-07-02&to=2027-07-02&category=Photography&partnerName=Registry&location=Kolkata&source=GOOGLE&lifecycle=ENQUIRY`).set(auth(full)).expect(200);
  assert.equal(result.body.records.length, 1); assert.equal(result.body.records[0].date, '2027-07-01');
  const none = await request(app).get(`${path}?location=.*`).set(auth(full)).expect(200); assert.equal(none.body.records.length, 0);
  for (const query of ['vendor=bad', 'source=bad', 'lifecycle=bad', 'from=2027-02-30', 'from=2027-06-02&to=2027-06-01', 'page=1.5', 'review=bad', 'conflict=true', 'location[x]=1']) await request(app).get(`${path}?${query}`).set(auth(full)).expect(400);
});
test('review flags are separate, audited, idempotent, revision protected and preserve Partner declarations', async () => {
  const row = await create(), original = await VendorBlockout.findById(row._id).lean();
  const body = { review: 'FLAGGED', reason: 'Review operational scope', revision: row.revision, idempotencyKey: key() };
  await request(app).post(`${path}/${row._id}/review`).set(auth(restricted)).send(body).expect(403);
  await request(app).post(`${path}/${row._id}/review`).set(auth(editor)).send(body).expect(200);
  await request(app).post(`${path}/${row._id}/review`).set(auth(editor)).send(body).expect(200);
  await request(app).post(`${path}/${row._id}/review`).set(auth(editor)).send({ ...body, reason: 'Different reused key' }).expect(409);
  await request(app).post(`${path}/${row._id}/review`).set(auth(editor)).send({ ...body, review: 'RESOLVED', idempotencyKey: key() }).expect(409);
  const flagged = await request(app).get(`${path}?review=FLAGGED`).set(auth(restricted)).expect(200); assert.ok(flagged.body.records.some(item => item._id === row._id));
  const saved = await VendorBlockout.findById(row._id).lean(); assert.deepEqual(saved.external, original.external); assert.deepEqual(saved.externalBooking, original.externalBooking); assert.equal(saved.history.length, original.history.length + 1);
  const resolved = await request(app).post(`${path}/${row._id}/review`).set(auth(editor)).send({ ...body, review: 'RESOLVED', revision: saved.revision, idempotencyKey: key() }).expect(200); assert.equal(resolved.body.review, 'RESOLVED');
  assert.equal(await CoreBooking.countDocuments(), 0);
});
test('review filter applies before pagination and no mirror duplicates are created', async () => {
  const rows = await VendorBlockout.find({ vendor: vendor._id }).lean();
  const template = rows[0];
  await VendorBlockout.insertMany(Array.from({ length: 27 }, (_, i) => ({ vendor: vendor._id, recordType: 'EXTERNAL_COMMITMENT', date: '2028-01-01', endDate: '2028-01-01', externalBooking: { lifecycle: 'ENQUIRY', acquisitionChannel: 'DIRECT' }, history: [] })));
  const result = await request(app).get(`${path}?review=RESOLVED`).set(auth(full)).expect(200);
  assert.ok(result.body.records.length > 0); assert.ok(result.body.records.every(row => row.review === 'RESOLVED'));
  const all = await request(app).get(path).set(auth(full)).expect(200); assert.equal(all.body.records.length, 25); assert.equal(all.body.hasMore, true);
  const next = await request(app).get(`${path}?page=1`).set(auth(full)).expect(200); assert.ok(next.body.records.every(row => !all.body.records.some(other => other._id === row._id)));
});
test('private document downloads require both personal-data and finance access, are audited and expire', async t => {
  const row = await create();
  const saved = await VendorBlockout.findById(row._id); saved.externalBooking.attachments.push({ key: key(), name: 'contract.pdf', kind: 'CONTRACT', publicId: 'test-only-private-key', resourceType: 'raw', format: 'pdf', actor: 'qa', at: new Date() }); await saved.save();
  const attachment = saved.externalBooking.attachments[0];
  const url = `${path}/${row._id}/attachments/${attachment._id}/download`;
  await request(app).get(url).set(auth(restricted)).expect(403); await request(app).get(url).set(auth(editor)).expect(403);
  const old = Object.fromEntries(['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].map(k => [k, process.env[k]]));
  Object.assign(process.env, { CLOUDINARY_CLOUD_NAME: 'test-only', CLOUDINARY_API_KEY: 'test-only', CLOUDINARY_API_SECRET: 'test-only' });
  t.after(() => { for (const [k, value] of Object.entries(old)) if (value === undefined) delete process.env[k]; else process.env[k] = value; });
  t.mock.method(cloudinary.utils, 'private_download_url', () => 'https://example.test/private-signed-fixture');
  const result = await request(app).get(url).set(auth(full)).expect(200);
  assert.ok(new Date(result.body.expiresAt) > new Date()); assert.ok(new Date(result.body.expiresAt) < new Date(Date.now() + 301000));
  assert.ok(await AdminAuditLog.exists({ action: 'EXTERNAL_BOOKING_ADMIN_DOCUMENT_ACCESS', targetId: row._id }));
  await request(app).get(`${path}/invalid`).set(auth(full)).expect(404);
});
