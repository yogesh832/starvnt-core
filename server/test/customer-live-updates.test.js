import { before, after, test, mock } from 'node:test';
import { chatSafetyProvider } from '../src/common/chatSafety.service.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { externalConn, adminConn } from '../src/db/index.js';
import { createApp } from '../src/app.js';
import { ExternalUser } from '../src/external/models/ExternalUser.js';
import { ExternalSession } from '../src/external/models/ExternalSession.js';
import { VendorOrganization } from '../src/external/models/VendorOrganization.js';
import { VendorMessageThread } from '../src/external/models/VendorMessageThread.js';
import { signExternalAccessToken } from '../src/external/utils/tokens.js';
import { publishCustomerUpdate, subscribeCustomerUpdates } from '../src/common/customerLiveUpdates.js';
import { CustomerEvent, EventMessage, CustomerNotification } from '../src/customer/models/index.js';

let mongo, app, server, base;
before(async () => {
  const blocked = new Set(['98765 43210','nine eight seven six five four three two one zero','Can we talk separately?','https://wa.me/919876543210','Call me directly']);
  mock.method(chatSafetyProvider, 'generate', async ({ candidate }) => ({ decision: blocked.has(candidate) ? 'BLOCK' : 'ALLOW', category: blocked.has(candidate) ? 'CONTACT_DETAILS' : 'NONE' }));
  mongo = await MongoMemoryServer.create();
  await Promise.all([externalConn.openUri(mongo.getUri('customer_live')), adminConn.openUri(mongo.getUri('customer_live_admin'))]);
  app = createApp(); server = app.listen(0, '127.0.0.1'); await new Promise(done => server.once('listening', done)); base = `http://127.0.0.1:${server.address().port}`;
}, { timeout: 120000 });
after(async () => { server?.closeAllConnections(); if (server) await new Promise(done => server.close(done)); await Promise.all([externalConn.close(), adminConn.close()]); await mongo?.stop(); });
async function user(accountType) {
  const owner = await ExternalUser.create({ fullName: `Test ${accountType}`, email: `${randomUUID()}@example.test`, accountType });
  if (accountType === 'VENDOR') { const vendor = await VendorOrganization.create({ owner: owner._id, businessName: 'Test Photography' }); owner.vendorOrganization = vendor._id; await owner.save(); }
  const session = await ExternalSession.create({ user: owner._id, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3600000) });
  return { owner, session, token: signExternalAccessToken(owner, session._id) };
}
const auth = u => ({ Authorization: `Bearer ${u.token}` });
async function stream(u) {
  const controller = new AbortController();
  const response = await fetch(`${base}/api/customer/messages/live`, { headers: auth(u), signal: controller.signal });
  assert.equal(response.status, 200); assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const reader = response.body.getReader();
  const first = await reader.read(); assert.match(new TextDecoder().decode(first.value), /connected/);
  return { controller, reader };
}
async function readHint(reader) {
  const timeout = setTimeout(() => {}, 4000);
  try { return await Promise.race([reader.read(), new Promise((_, reject) => { setTimeout(() => reject(new Error('Live hint not delivered within 2 seconds')), 2000).unref(); })]); }
  finally { clearTimeout(timeout); }
}
test('live invalidations are customer-scoped and subscriptions are cleaned up', () => {
  const calls = []; const a = subscribeCustomerUpdates('a', () => calls.push('a')); const b = subscribeCustomerUpdates('b', () => calls.push('b'));
  publishCustomerUpdate('a'); assert.deepEqual(calls, ['a']); a(); publishCustomerUpdate('a'); assert.deepEqual(calls, ['a']); b();
  const listeners = Array.from({ length: 8 }, () => subscribeCustomerUpdates('bounded', () => {}));
  assert.equal(subscribeCustomerUpdates('bounded', () => {}), null); listeners.forEach(fn => fn()); assert.equal(typeof subscribeCustomerUpdates('bounded', () => {})(), 'undefined');
});
test('live stream requires a current customer session and rejects vendor identities', async () => {
  const vendor = await user('VENDOR');
  await request(app).get('/api/customer/messages/live').expect(401);
  await request(app).get('/api/customer/messages/live').set(auth(vendor)).expect(403);
  const customer = await user('CUSTOMER'); await ExternalSession.updateOne({ _id: customer.session._id }, { $set: { revokedAt: new Date() } });
  await request(app).get('/api/customer/messages/live').set(auth(customer)).expect(401);
});
test('a real vendor reply pushes an immediate refresh hint and remains owner-isolated on read', async () => {
  const customer = await user('CUSTOMER'), other = await user('CUSTOMER'), vendor = await user('VENDOR');
  const thread = await VendorMessageThread.create({ vendor: vendor.owner.vendorOrganization, customer: customer.owner._id, clientName: 'Test Customer', eventName: 'Test wedding', status: 'ACTIVE', messages: [] });
  const connection = await stream(customer);
  try {
    const hint = readHint(connection.reader);
    await request(app).post(`/api/vendor/messages/threads/${thread._id}`).set(auth(vendor)).send({ text: 'A real test reply' }).expect(201);
    const event = new TextDecoder().decode((await hint).value); assert.match(event, /refresh/); assert.equal(event.includes('A real test reply'), false); assert.equal(event.includes(String(customer.owner._id)), false);
    const result = await request(app).get(`/api/customer/messages/threads/${thread._id}`).set(auth(customer)).expect(200);
    assert.equal(result.body.messages.at(-1).body, 'A real test reply');
    assert.equal((await VendorMessageThread.findById(thread._id)).unreadClientCount, 0);
    await request(app).get(`/api/customer/messages/threads/${thread._id}`).set(auth(other)).expect(404);
  } finally { connection.controller.abort(); }
});
test('customer replies are persisted once, notify the vendor and hint other customer tabs', async () => {
  const customer = await user('CUSTOMER'), vendor = await user('VENDOR');
  const thread = await VendorMessageThread.create({ vendor: vendor.owner.vendorOrganization, customer: customer.owner._id, clientName: 'Test Customer', eventName: 'Test wedding', status: 'ACTIVE', messages: [] });
  const connection = await stream(customer);
  try {
    const hint = readHint(connection.reader);
    await request(app).post(`/api/customer/messages/threads/${thread._id}`).set(auth(customer)).send({ body: 'Please confirm the timing.' }).expect(201);
    assert.match(new TextDecoder().decode((await hint).value), /refresh/);
    const saved = await VendorMessageThread.findById(thread._id); assert.equal(saved.messages.length, 1); assert.equal(saved.unreadVendorCount, 1);
    await VendorMessageThread.updateOne({ _id: thread._id }, { $set: { status: 'BLOCKED' } });
    await request(app).post(`/api/customer/messages/threads/${thread._id}`).set(auth(customer)).send({ body: 'Blocked reply' }).expect(409);
    const read = await request(app).get(`/api/customer/messages/threads/${thread._id}`).set(auth(customer)).expect(200); assert.equal(read.body.status, 'BLOCKED');
  } finally { connection.controller.abort(); }
});

test('contact sharing is blocked before persistence for customer, vendor and legacy event API messages', async () => {
  const customer = await user('CUSTOMER'), vendor = await user('VENDOR');
  const event = await CustomerEvent.create({ customer: customer.owner._id, title: 'Message policy fixture', eventType: 'wedding', city: 'Kolkata' });
  const thread = await VendorMessageThread.create({ vendor: vendor.owner.vendorOrganization, customer: customer.owner._id, customerEvent: event._id, clientName: 'Test Customer', eventName: 'Test wedding', status: 'ACTIVE', messages: [] });
  const customerUrl = `/api/customer/messages/threads/${thread._id}`, vendorUrl = `/api/vendor/messages/threads/${thread._id}`;
  await request(app).post(customerUrl).send({ body: 'Hello' }).expect(401);
  await request(app).post(vendorUrl).send({ text: 'Hello' }).expect(401);
  for (const body of ['98765 43210', 'nine eight seven six five four three two one zero', 'Can we talk separately?', 'https://wa.me/919876543210']) {
    const c = await request(app).post(customerUrl).set(auth(customer)).send({ body }).expect(400);
    assert.equal(c.body.error, 'CHAT_MESSAGE_NOT_DELIVERED');
    const v = await request(app).post(vendorUrl).set(auth(vendor)).send({ text: body }).expect(400);
    assert.equal(v.body.error, 'CHAT_MESSAGE_NOT_DELIVERED');
    const legacy = await request(app).post(`/api/customer/events/${event._id}/messages`).set(auth(customer)).send({ body }).expect(400);
    assert.equal(legacy.body.error, 'CHAT_MESSAGE_NOT_DELIVERED');
  }
  await request(app).post('/api/vendor/messages/threads').set(auth(vendor)).send({ clientName: 'New client', text: 'Call me directly' }).expect(400);
  const unchanged = await VendorMessageThread.findById(thread._id);
  assert.equal(unchanged.messages.length, 0); assert.equal(unchanged.unreadClientCount, 0); assert.equal(unchanged.unreadVendorCount, 0);
  assert.equal(await EventMessage.countDocuments({ event: event._id }), 0);
  await request(app).post(customerUrl).set(auth(customer)).send({ body: 'The ceremony is on 2027-02-14 at 16:00, budget ₹50,000.' }).expect(201);
  await request(app).post(vendorUrl).set(auth(vendor)).send({ text: 'Confirmed. We will keep all details here on STARVNT.' }).expect(201);
  assert.equal((await VendorMessageThread.findById(thread._id)).messages.length, 2);
  await ExternalSession.updateOne({ _id: customer.session._id }, { $set: { revokedAt: new Date() } });
  await request(app).post(customerUrl).set(auth(customer)).send({ body: 'Hello' }).expect(401);
});

test('local knowledge checks both senders before delivery without calling the AI reviewer', async t => {
  const customer = await user('CUSTOMER'), vendor = await user('VENDOR');
  const thread = await VendorMessageThread.create({ vendor: vendor.owner.vendorOrganization, customer: customer.owner._id, clientName: 'Knowledge fixture', eventName: 'Test event', status: 'ACTIVE', messages: [] });
  let modelCalls = 0;
  t.mock.method(chatSafetyProvider, 'generate', async () => { modelCalls += 1; throw new Error('AI unavailable'); });
  const customerUrl = `/api/customer/messages/threads/${thread._id}`;
  const vendorUrl = `/api/vendor/messages/threads/${thread._id}`;
  await request(app).post(customerUrl).set(auth(customer)).send({ body: 'We expect 200 guests' }).expect(201);
  await request(app).post(vendorUrl).set(auth(vendor)).send({ text: 'The event is in Kolkata' }).expect(201);
  await request(app).post(customerUrl).set(auth(customer)).send({ body: 'Call my mobile 98765 43210' }).expect(400);
  await request(app).post(vendorUrl).set(auth(vendor)).send({ text: 'Pay directly to my UPI' }).expect(400);
  const saved = await VendorMessageThread.findById(thread._id);
  assert.deepEqual(saved.messages.map(message => message.text), ['We expect 200 guests', 'The event is in Kolkata']);
  assert.equal(modelCalls, 0);
  assert.equal(saved.unreadVendorCount, 1);
  assert.equal(saved.unreadClientCount, 1);
});

test('recipient gets no message or unread update until the AI verdict permits delivery', async t => {
  const customer = await user('CUSTOMER'), vendor = await user('VENDOR');
  const thread = await VendorMessageThread.create({ vendor: vendor.owner.vendorOrganization, customer: customer.owner._id, clientName: 'Test Customer', eventName: 'Test event', status: 'ACTIVE', messages: [] });
  let release, entered;
  const started = new Promise(resolve => { entered = resolve; });
  t.mock.method(chatSafetyProvider, 'generate', async () => { entered(); return new Promise(resolve => { release = resolve; }); });
  const delivery = request(app).post(`/api/vendor/messages/threads/${thread._id}`).set(auth(vendor)).send({ text: 'The ceremony timing is confirmed.' }).then(result => result);
  await started;
  const before = await VendorMessageThread.findById(thread._id);
  assert.equal(before.messages.length, 0); assert.equal(before.unreadClientCount, 0);
  const recipient = await request(app).get(`/api/customer/messages/threads/${thread._id}`).set(auth(customer)).expect(200);
  assert.equal(recipient.body.messages.length, 0);
  release({ decision: 'ALLOW', category: 'NONE' });
  assert.equal((await delivery).status, 201);
  assert.equal((await VendorMessageThread.findById(thread._id)).messages.length, 1);
});

test('AI outages and malformed responses never deliver, notify or increment unread', async t => {
  const customer = await user('CUSTOMER'), vendor = await user('VENDOR');
  const thread = await VendorMessageThread.create({ vendor: vendor.owner.vendorOrganization, customer: customer.owner._id, clientName: 'Test Customer', eventName: 'Test event', status: 'ACTIVE', messages: [] });
  t.mock.method(chatSafetyProvider, 'generate', async () => { throw new Error('Provider unavailable'); });
  const failed = await request(app).post(`/api/vendor/messages/threads/${thread._id}`).set(auth(vendor)).send({ text: 'Test message' }).expect(503);
  assert.equal(failed.body.error, 'CHAT_DELIVERY_UNAVAILABLE');
  const customerFailed = await request(app).post(`/api/customer/messages/threads/${thread._id}`).set(auth(customer)).send({ body: 'Test message' }).expect(503);
  assert.equal(customerFailed.body.error, 'CHAT_DELIVERY_UNAVAILABLE');
  const saved = await VendorMessageThread.findById(thread._id);
  assert.equal(saved.messages.length, 0); assert.equal(saved.unreadClientCount, 0);
  assert.equal(await CustomerNotification.countDocuments({ customer: customer.owner._id }), 0);
});
