// Explicit opt-in provider check. Production databases are never connected.
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { v2 as cloudinary } from 'cloudinary';

if (!process.argv.includes('--live-cloudinary')) throw new Error('Explicit --live-cloudinary opt-in required.');
const output = resolve('tmp/qa/handbook-review/live-storage');
mkdirSync(output, { recursive: true });
const env = dotenv.parse(readFileSync(resolve('server/.env')));
for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
  if (!env[key]) throw new Error(`${key} is not configured.`);
  process.env[key] = env[key];
}
Object.assign(process.env, {
  NODE_ENV: 'test', STARVNT_ENV_FILE: resolve(output, 'isolated.env'),
  JWT_EXTERNAL_SECRET: randomUUID(), JWT_ADMIN_SECRET: randomUUID(),
  RESEND_API_KEY: '', EMAIL_SERVER_HOST: '', GEMINI_API_KEY: '', OPENAI_API_KEY: '',
});
const { externalConn, adminConn } = await import('../src/db/index.js');
const { createApp } = await import('../src/app.js');
const { ExternalUser } = await import('../src/external/models/ExternalUser.js');
const { ExternalSession } = await import('../src/external/models/ExternalSession.js');
const { VendorOrganization } = await import('../src/external/models/VendorOrganization.js');
const { VendorBlockout } = await import('../src/external/models/VendorBlockout.js');
const { signExternalAccessToken } = await import('../src/external/utils/tokens.js');
const { externalBookingCalendar } = await import('../../shared/externalBookingCalendar.js');
const evidence = { environment: 'ephemeral MongoDB / actual Cloudinary', checks: {} };
let mongo, stored;
try {
  mongo = await MongoMemoryServer.create();
  await Promise.all([externalConn.openUri(mongo.getUri('qa_external')), adminConn.openUri(mongo.getUri('qa_admin'))]);
  await Promise.all(Object.values(externalConn.models).map(model => model.init()));
  const owner = await ExternalUser.create({ fullName: 'Synthetic Storage QA', email: `storage-${randomUUID()}@example.test`, accountType: 'VENDOR' });
  const vendor = await VendorOrganization.create({ owner: owner._id, businessName: 'Synthetic Storage QA', category: 'Photography', location: 'Kolkata' });
  owner.vendorOrganization = vendor._id; await owner.save();
  const session = await ExternalSession.create({ user: owner._id, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3600000) });
  const auth = { Authorization: `Bearer ${signExternalAccessToken(owner, session._id)}` };
  const app = createApp();
  const created = await request(app).post('/api/vendor/external-bookings').set(auth).send({
    date: '2027-02-20', endDate: '2027-02-21', allDay: false, startTime: '22:00', endTime: '02:00', timezone: 'Asia/Kolkata', scope: 'BUSINESS', reason: 'Synthetic provider verification', idempotencyKey: randomUUID(), external: {},
    externalBooking: { lifecycle: 'ENQUIRY', acquisitionChannel: 'DIRECT', eventName: 'STARVNT QA calendar import — synthetic', totalAmount: 0, lineItems: [], allocations: [], buffers: {} },
  }).expect(201);
  const booking = created.body.booking;
  evidence.checks.booking = 'created in ephemeral database';
  const bytes = readFileSync(resolve('tmp/qa/handbook-review/files/synthetic-contract.pdf'));
  const uploadKey = randomUUID();
  const upload = () => request(app).post(`/api/vendor/external-bookings/${booking._id}/attachments`).set(auth).field('kind', 'CONTRACT').field('idempotencyKey', uploadKey).attach('file', bytes, { filename: 'synthetic-contract.pdf', contentType: 'application/pdf' });
  const uploaded = await upload();
  if (uploaded.status !== 201) throw new Error(`Upload returned ${uploaded.status}: ${uploaded.body.error || uploaded.body.message || 'provider failure'}`);
  const row = await VendorBlockout.findById(booking._id);
  stored = row.externalBooking.attachments[0];
  assert.ok(stored);
  evidence.checks.upload = 'actual provider upload / authenticated storage';
  await upload().expect(201);
  assert.equal((await VendorBlockout.findById(booking._id)).externalBooking.attachments.length, 1);
  evidence.checks.retry = 'same key replay retains exactly one attachment';
  const access = await request(app).get(`/api/vendor/external-bookings/${booking._id}/attachments/${stored._id}/download`).set(auth).expect(200);
  const response = await fetch(access.body.url, { signal: AbortSignal.timeout(30000) });
  evidence.checks.downloadStatus = response.status;
  if (!response.ok) throw new Error(`Signed private download returned ${response.status}.`);
  const downloaded = Buffer.from(await response.arrayBuffer());
  assert.equal(createHash('sha256').update(downloaded).digest('hex'), createHash('sha256').update(bytes).digest('hex'));
  writeFileSync(resolve(output, 'downloaded-synthetic-contract.pdf'), downloaded);
  evidence.checks.download = 'downloaded bytes match uploaded PDF SHA-256';
  const anonymous = cloudinary.url(stored.publicId, { resource_type: stored.resourceType, type: 'authenticated', secure: true, format: stored.format });
  const denied = await fetch(anonymous, { signal: AbortSignal.timeout(30000) });
  assert.ok([401, 403, 404].includes(denied.status), `Unsigned download unexpectedly returned ${denied.status}`);
  evidence.checks.unsignedAccess = denied.status;
  const expiresAt = Math.floor(Date.now() / 1000) + 12;
  const shortUrl = cloudinary.utils.private_download_url(stored.publicId, stored.format, { resource_type: stored.resourceType, type: 'authenticated', expires_at: expiresAt, attachment: true });
  const beforeExpiry = await fetch(shortUrl, { signal: AbortSignal.timeout(30000) });
  assert.equal(beforeExpiry.status, 200); await beforeExpiry.arrayBuffer();
  await new Promise(done => setTimeout(done, Math.max(0, (expiresAt + 2) * 1000 - Date.now())));
  const expired = await fetch(shortUrl, { signal: AbortSignal.timeout(30000) });
  assert.ok([401, 403, 404].includes(expired.status), `Expired link unexpectedly returned ${expired.status}`);
  evidence.checks.expiry = { before: beforeExpiry.status, after: expired.status, durationSeconds: 12 };
  writeFileSync(resolve(output, 'starvnt-synthetic-calendar.ics'), externalBookingCalendar(booking, 60));
  evidence.checks.calendar = 'saved API timestamps exported as .ics; application import still requires verification';
  evidence.result = 'PASS';
} catch (error) {
  evidence.result = 'FAIL';
  // Avoid provider messages containing credentials or signed URLs in reports.
  evidence.failure = String(error.message).replace(/https?:\/\/\S+/g, '[redacted URL]').slice(0, 400);
  process.exitCode = 1;
} finally {
  if (stored) {
    try {
      const cleanup = await cloudinary.uploader.destroy(stored.publicId, { resource_type: stored.resourceType, type: 'authenticated', invalidate: true });
      evidence.cleanup = cleanup.result;
    } catch { evidence.cleanup = 'failed; synthetic asset requires cleanup'; }
  }
  await Promise.allSettled([externalConn.close(), adminConn.close()]);
  if (mongo) await mongo.stop();
  writeFileSync(resolve(output, 'report.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
}
