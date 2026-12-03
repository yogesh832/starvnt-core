import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { adminConn, externalConn } from '../src/db/index.js';
import { AdminUser } from '../src/admin/models/AdminUser.js';
import { AdminSession } from '../src/admin/models/AdminSession.js';
import { GrowthProspect } from '../src/admin/models/GrowthProspect.js';
import { GrowthContent } from '../src/admin/models/GrowthContent.js';
import { signAdminAccessToken } from '../src/admin/utils/tokens.js';
import { CustomerEvent, EventRequirement } from '../src/customer/models/index.js';
import { VendorOrganization } from '../src/external/models/VendorOrganization.js';

const path = '/api/admin/growth/prospects';
let mongo, app;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await Promise.all([adminConn.openUri(mongo.getUri('growth_prospects')), externalConn.openUri(mongo.getUri('growth_market'))]);
  await Promise.all([GrowthProspect.init(), GrowthContent.init()]);
  app = createApp();
}, { timeout: 90000 });
after(async () => {
  await Promise.all([adminConn.close(), externalConn.close()]);
  await mongo?.stop();
});

async function staff(permissions, includeId = false) {
  const user = await AdminUser.create({ fullName: 'Growth staff', email: `${randomUUID()}@example.test`,
    passwordHash: 'fixture', role: 'ADMIN', permissions });
  const session = await AdminSession.create({ admin: user._id, refreshTokenHash: randomUUID(),
    expiresAt: new Date(Date.now() + 3600000) });
  const headers = { Authorization: `Bearer ${signAdminAccessToken(user, session._id)}` };
  return includeId ? { headers, id: String(user._id) } : headers;
}

test('prospects require growth permission and duplicate or replayed writes preserve the original record', async () => {
  const writer = await staff(['growth.read', 'growth.manage']);
  const reader = await staff(['growth.read']);
  const fields = { type: 'venue', name: 'Studio + Hall', city: 'Kolkata', nextFollowUpAt: '2026-12-09T10:30+05:30' };
  const post = body => request(app).post(path).set(writer).send(body);
  await request(app).get(`${path}?type=venue`).expect(401);
  await request(app).post(path).set(reader).send({ ...fields, idempotencyKey: randomUUID() }).expect(403);
  const create = { ...fields, idempotencyKey: randomUUID() };
  const first = (await post(create).expect(201)).body.prospect;
  assert.equal((await post(create).expect(201)).body.prospect._id, first._id);
  await post({ ...create, nextFollowUpAt: '2026-12-10T10:30+05:30' }).expect(409);
  await post({ ...create, name: '  STUDIO   + HALL ', idempotencyKey: randomUUID() }).expect(409);
  const results = (await request(app).get(path).query({ type: 'venue', q: '+' }).set(reader).expect(200)).body;
  assert.equal(results.prospects.length, 1);
  assert.equal(results.counts.NEW, 1);

  const update = { ...fields, stage: 'CONTACTED', revision: first.revision, reason: 'Introduced STARVNT to the venue representative.', idempotencyKey: randomUUID() };
  const put = body => request(app).put(`${path}/${first._id}`).set(writer).send(body);
  await put({ ...update, stage: 'HANDED_OFF' }).expect(409);
  const updated = (await put(update).expect(200)).body;
  assert.equal(updated.prospect.stage, 'CONTACTED');
  assert.deepEqual(updated.nextStages, ['QUALIFIED', 'CLOSED']);
  assert.equal((await put(update).expect(200)).body.prospect.history.length, 2);
  await put({ ...update, idempotencyKey: randomUUID() }).expect(409);
});

test('market report applies lead ownership and counts only active, unrestricted vendors', async () => {
  const { id, headers } = await staff(['leads.read', 'vendors.read'], true);
  const leadOnly = await staff(['leads.read']);
  const assign = await staff(['leads.read', 'leads.assign', 'vendors.read']);
  const customer = new mongoose.Types.ObjectId();
  const event = await CustomerEvent.create({ customer, city: 'Kolkata', eventType: 'wedding' });
  await EventRequirement.create([
    { event: event._id, category: 'photography', crm: { owner: id } },
    { event: event._id, category: 'decoration' },
  ]);
  await VendorOrganization.create([
    { owner: new mongoose.Types.ObjectId(), businessName: 'Eligible Studio', location: ' KOLKATA ', status: 'ACTIVE', activationState: 'ACTIVE', isCommerciallyActive: true },
    { owner: new mongoose.Types.ObjectId(), businessName: 'Restricted Studio', location: 'Kolkata', status: 'ACTIVE', activationState: 'ACTIVE', isCommerciallyActive: true, isRestricted: true },
  ]);
  const market = '/api/admin/crm/market?days=30';
  await request(app).get(market).set(leadOnly).expect(403);
  const own = (await request(app).get(market).set(headers).expect(200)).body;
  assert.equal(own.totalLeads, 1);
  assert.equal(own.totalVendors, 1);
  assert.deepEqual(own.locations, [{ key: 'kolkata', leads: 1, vendors: 1, services: [{ category: 'photography', count: 1 }] }]);
  assert.equal((await request(app).get(market).set(assign).expect(200)).body.totalLeads, 2);
});

test('content planning validates dates and revision-safe edits within a monthly view', async () => {
  const writer = await staff(['growth.read', 'growth.manage']);
  const reader = await staff(['growth.read']);
  const content = '/api/admin/growth/content';
  const draft = { title: 'Winter event guide', channel: 'Instagram', plannedDate: '2026-12-09', status: 'DRAFT', idempotencyKey: randomUUID() };
  const create = body => request(app).post(content).set(writer).send(body);
  await request(app).post(content).set(reader).send(draft).expect(403);
  await create({ ...draft, plannedDate: '2026-02-31' }).expect(400);
  const saved = (await create(draft).expect(201)).body.item;
  assert.equal((await create(draft).expect(201)).body.item._id, saved._id);
  const changes = { ...draft, idempotencyKey: randomUUID(), revision: saved.revision, status: 'PLANNED', caption: 'Book a winter event' };
  const update = body => request(app).put(`${content}/${saved._id}`).set(writer).send(body);
  await update(changes).expect(400);
  changes.plannedTime = '10:00';
  await update(changes).expect(200);
  assert.equal((await update(changes).expect(200)).body.item.history.length, 2);
  await update({ ...changes, plannedTime: '11:00' }).expect(409);
  const december = (await request(app).get(`${content}?month=2026-12`).set(reader).expect(200)).body;
  assert.equal(december.items[0].status, 'PLANNED');
  assert.equal(december.timezone, 'Asia/Kolkata');
  const january = (await request(app).get(`${content}?month=2027-01`).set(reader).expect(200)).body;
  assert.deepEqual(january.items, []);
});
