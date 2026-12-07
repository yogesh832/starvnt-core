import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { adminConn, externalConn } from '../src/db/index.js';
import { ExternalUser } from '../src/external/models/ExternalUser.js';
import { ExternalSession } from '../src/external/models/ExternalSession.js';
import { VendorOrganization } from '../src/external/models/VendorOrganization.js';
import { signExternalAccessToken } from '../src/external/utils/tokens.js';
import { PushJob, PushSubscription } from '../src/notifications/push.models.js';
import { deliverOne, runPushBatch } from '../src/notifications/push.service.js';

const api = '/api/push/devices';
const projectId = randomUUID();
const original = { pushEnabled: config.pushEnabled, pushProjectId: config.pushProjectId };
let app, mongo;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await Promise.all([adminConn.openUri(mongo.getUri('push_admin')), externalConn.openUri(mongo.getUri('push_external'))]);
  await Promise.all([PushJob.init(), PushSubscription.init()]);
  Object.assign(config, { pushEnabled: true, pushProjectId: projectId });
  app = createApp();
}, { timeout: 90000 });
after(async () => {
  Object.assign(config, original);
  await Promise.all([adminConn.close(), externalConn.close()]);
  await mongo?.stop();
});

async function account(accountType) {
  const user = await ExternalUser.create({ fullName: 'Fixture account', accountType, email: `${randomUUID()}@example.test` });
  if (accountType === 'VENDOR') {
    const vendor = await VendorOrganization.create({ owner: user._id, businessName: 'Fixture vendor' });
    user.vendorOrganization = vendor._id;
    await user.save();
  }
  const session = await ExternalSession.create({ user: user._id, accountType, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3600000) });
  return { user, headers: { Authorization: `Bearer ${signExternalAccessToken(user, session._id, accountType)}` } };
}

test('device diagnostics reflect configuration and queue a test only for its current authenticated owner', async () => {
  const installationId = randomUUID();
  const status = `${api}/${installationId}/status`;
  const selfTest = `${api}/${installationId}/test`;
  const customer = await account('CUSTOMER');
  const other = await account('CUSTOMER');
  const vendor = await account('VENDOR');
  const registration = { installationId, platform: 'android', token: 'ExpoPushToken[fixture_customer]', projectId };
  config.pushEnabled = false;
  try {
    assert.deepEqual((await request(app).get(status).set(customer.headers).expect(200)).body, { configured: false, registered: false });
    await request(app).post(api).set(customer.headers).send(registration).expect(503);
  } finally { config.pushEnabled = true; }
  await request(app).get(status).expect(401);
  const wrongProject = await request(app).post(api).set(customer.headers).send({ ...registration, projectId: randomUUID() }).expect(400);
  assert.equal(wrongProject.body.error, 'PUSH_PROJECT_MISMATCH');
  await request(app).post(api).set(customer.headers).send(registration).expect(200);
  await request(app).post(api).set(vendor.headers).send({ ...registration, installationId: randomUUID(), token: 'ExpoPushToken[fixture_vendor]' }).expect(200);
  assert.equal((await request(app).get(status).set(other.headers).expect(200)).body.registered, false);
  await request(app).post(selfTest).set(other.headers).expect(409);
  await request(app).post(selfTest).set(customer.headers).expect(202);
  await request(app).post(selfTest).set(customer.headers).expect(202);
  const job = await PushJob.findOne({ sourceId: /^device-test:/ }).lean();
  assert.equal(await PushJob.countDocuments({ sourceId: job.sourceId, subscription: job.subscription }), 1);
  const sent = await deliverOne(job, { request: async (endpoint, messages) => {
    assert.equal(endpoint, 'send');
    assert.equal(messages[0].to, registration.token);
    return [{ status: 'ok', id: 'fixture-ticket' }];
  } });
  assert.equal(sent.status, 'RECEIPT');
  assert.ok(new Date(sent.nextAttemptAt).getTime() - Date.now() <= 15000);
  const pending = await deliverOne(await PushJob.findById(job._id).lean(), { request: async (endpoint, body) => {
    assert.equal(endpoint, 'getReceipts');
    assert.deepEqual(body, { ids: ['fixture-ticket'] });
    return {};
  } });
  assert.equal(pending.status, 'RECEIPT');
  assert.ok(new Date(pending.nextAttemptAt).getTime() - Date.now() <= 30000);
  assert.equal((await PushJob.findById(job._id).lean()).ticketId, 'fixture-ticket');
  await deliverOne(await PushJob.findById(job._id).lean(), { request: async (endpoint) => {
    assert.equal(endpoint, 'getReceipts');
    return { 'fixture-ticket': { status: 'ok' } };
  } });
  const result = (await request(app).get(status).set(customer.headers).expect(200)).body;
  assert.equal(result.test.status, 'SENT');
  assert.equal(JSON.stringify(result).includes('fixture_customer'), false);
});

test('a platform credential error lets the worker continue to other devices', async () => {
  const bindings = await PushSubscription.find({ enabled: true }).limit(2).lean();
  for (const binding of bindings) await PushJob.create({
    subscription: binding._id, bindingId: binding.bindingId, sourceId: randomUUID(),
    status: 'QUEUED', expiresAt: new Date(Date.now() + 3600000),
  });
  let count = 0;
  const result = await runPushBatch({ deliver: async () => (++count === 1 ? { lastError: 'InvalidCredentials' } : { status: 'SENT' }) });
  assert.equal(count, 2);
  assert.equal(result.configurationError, false);
  assert.equal(result.credentialErrors, 1);
});
