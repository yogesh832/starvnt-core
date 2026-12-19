// Local-only review environment. Ephemeral MongoDB and synthetic identities.
// Real document storage requires the explicit --live-cloudinary opt-in.
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import dotenv from 'dotenv';
const output = resolve('tmp/qa/handbook-review'); mkdirSync(output, { recursive: true });
Object.assign(process.env, {
  NODE_ENV: 'test', STARVNT_ENV_FILE: resolve(output, 'no-provider.env'),
  CLIENT_ORIGINS: 'http://127.0.0.1:5248', COOKIE_SECURE: 'false', COOKIE_DOMAIN: '',
  JWT_EXTERNAL_SECRET: randomUUID(), JWT_ADMIN_SECRET: randomUUID(), ENABLE_DEV_TOOLS: 'false',
  // Longer-lived synthetic sessions keep this local design review usable.
  ACCESS_TOKEN_TTL: '2h', ADMIN_ACCESS_TOKEN_TTL: '2h',
  CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '',
  RESEND_API_KEY: '', EMAIL_SERVER_HOST: '', GEMINI_API_KEY: '', OPENAI_API_KEY: '',
});
const liveStorage = process.argv.includes('--live-cloudinary');
if (liveStorage) {
  const provider = dotenv.parse(readFileSync(resolve('server/.env')));
  for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
    if (!provider[key]) throw new Error(`${key} is required for live storage QA.`);
    process.env[key] = provider[key];
  }
}
const { MongoMemoryServer } = await import('mongodb-memory-server');
const express = (await import('express')).default;
const { externalConn, adminConn } = await import('../src/db/index.js');
const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { ExternalUser } = await import('../src/external/models/ExternalUser.js');
const { ExternalSession } = await import('../src/external/models/ExternalSession.js');
const { VendorOrganization } = await import('../src/external/models/VendorOrganization.js');
const { VendorService } = await import('../src/external/models/VendorService.js');
const { VendorResource } = await import('../src/external/models/VendorResource.js');
const { VendorCapability } = await import('../src/external/models/VendorCapability.js');
const { AdminUser } = await import('../src/admin/models/AdminUser.js');
const { AdminSession } = await import('../src/admin/models/AdminSession.js');
const { signExternalAccessToken, generateRefreshToken, hashRefreshToken } = await import('../src/external/utils/tokens.js');
const { signAdminAccessToken } = await import('../src/admin/utils/tokens.js');
const { saveCommitment, recordExternalReceipt } = await import('../src/external/services/commitments.service.js');
let mongo, apiServer, siteServer;
try {
  mongo = await MongoMemoryServer.create();
  await Promise.all([externalConn.openUri(mongo.getUri('handbook_preview_external')), adminConn.openUri(mongo.getUri('handbook_preview_admin'))]);
  await Promise.all(Object.values(externalConn.models).map(model => model.init()));
  const owner = await ExternalUser.create({ fullName: 'Handbook Review Partner', email: 'handbook-partner@example.test', accountType: 'VENDOR' });
  const vendor = await VendorOrganization.create({ owner: owner._id, businessName: 'STARVNT Demo Photography', category: 'Photography', location: 'Kolkata', status: 'ACTIVE', isProfileCompleted: true });
  owner.vendorOrganization = vendor._id; await owner.save();
  const camera = await VendorResource.create({ vendor: vendor._id, name: 'Camera Kit A', type: 'EQUIPMENT', capacityUnits: 1 });
  const crew = await VendorResource.create({ vendor: vendor._id, name: 'Lead Photographer', type: 'TEAM', capacityUnits: 1 });
  const service = await VendorService.create({ vendor: vendor._id, name: 'Wedding Photography', category: 'Photography', status: 'ACTIVE', pricing: { basePrice: 45000 }, requiredResourceIds: [camera._id] });
  await VendorCapability.create({ vendor: vendor._id, vendorService: service._id, teamSize: 2, simultaneousEventLimit: 2 });
  const actor = { id: owner._id, role: 'VENDOR' };
  const booking = await saveCommitment(vendor._id, {
    date: '2027-02-20', endDate: '2027-02-20', startTime: '10:00', endTime: '18:00', allDay: false, timezone: 'Asia/Kolkata', recordType: 'EXTERNAL_COMMITMENT', scope: 'RESOURCE', resourceIds: [camera._id, crew._id], reason: 'Synthetic external wedding booking', idempotencyKey: randomUUID(),
    external: { customerName: 'Demo Wedding Client', customerPhone: '+919000000001', customerEmail: 'wedding-client@example.test', customerType: 'INDIVIDUAL', communicationPreferences: ['PHONE'], eventType: 'Wedding', location: 'Synthetic event address, Kolkata', venueName: 'Demo Celebration Hall', venueMapUrl: 'https://maps.google.com/?q=Kolkata', specialInstructions: 'Venue access opens 90 minutes before coverage.', reference: 'DEMO-WEDDING-001' },
    serviceLocation: { city: 'Kolkata', coordinates: { lat: 22.5726, lng: 88.3639 } },
    externalBooking: { acquisitionChannel: 'GOOGLE', lifecycle: 'CONFIRMED', eventName: 'Demo Wedding Coverage', guestCount: 120, totalAmount: 60000, agreedAdvance: 20000, lineItems: [{ service: service._id, name: 'Wedding Photography', quantity: 1, unitPrice: 60000 }], allocations: [{ resource: camera._id, units: 1 }, { resource: crew._id, units: 1 }], buffers: { setupMinutes: 60, teardownMinutes: 30, travelBeforeMinutes: 30, travelAfterMinutes: 30 } },
  }, actor);
  await recordExternalReceipt(vendor._id, booking._id, actor, { amount: 15000, method: 'BANK', receivedAt: new Date().toISOString(), reference: 'DEMO-RECEIPT-001', idempotencyKey: randomUUID(), revision: booking.revision });
  await saveCommitment(vendor._id, { date: '2027-03-10', endDate: '2027-03-10', startTime: '11:00', endTime: '16:00', allDay: false, timezone: 'Asia/Kolkata', recordType: 'EXTERNAL_COMMITMENT', scope: 'BUSINESS', reason: 'Synthetic enquiry', idempotencyKey: randomUUID(), external: { customerName: 'Demo Company', customerType: 'COMPANY', companyName: 'Example Events', eventType: 'Corporate Event' }, serviceLocation: { city: 'Kolkata' }, externalBooking: { acquisitionChannel: 'OTHER_PLATFORM', lifecycle: 'ENQUIRY', eventName: 'Demo Corporate Enquiry', totalAmount: 30000, agreedAdvance: 0, lineItems: [], allocations: [], buffers: {} } }, actor);
  const admin = await AdminUser.create({ fullName: 'Handbook Review Staff', email: 'handbook-staff@example.test', passwordHash: 'synthetic-no-password-login', permissions: ['vendors.read', 'vendors.update', 'availability.personal.read', 'payments.read'] });
  const restricted = await AdminUser.create({ fullName: 'Restricted Review Staff', email: 'handbook-restricted@example.test', passwordHash: 'synthetic-no-password-login', permissions: ['vendors.read'] });
  const expiresAt = new Date(Date.now() + 12 * 3600000);
  const partnerRefresh = generateRefreshToken();
  const partnerSession = await ExternalSession.create({ user: owner._id, accountType: 'VENDOR', refreshTokenHash: hashRefreshToken(partnerRefresh), expiresAt });
  const sessions = { partner: { identity: owner, session: partnerSession, refresh: partnerRefresh } };
  for (const [name, identity] of [['admin', admin], ['restricted', restricted]]) {
    const refresh = generateRefreshToken(); const session = await AdminSession.create({ admin: identity._id, refreshTokenHash: hashRefreshToken(refresh), expiresAt }); sessions[name] = { identity, session, refresh };
  }
  const api = createApp();
  apiServer = api.listen(4144, '127.0.0.1');
  const site = express();
  site.get('/__qa/:role', (req, res) => {
    const role = req.params.role, state = sessions[role];
    if (!state) return res.status(404).end();
    const partner = role === 'partner';
    const token = partner ? signExternalAccessToken(state.identity, state.session._id) : signAdminAccessToken(state.identity, state.session._id);
    res.cookie(partner ? config.refreshCookieName : config.adminRefreshCookieName, state.refresh, { httpOnly: true, sameSite: 'lax', secure: false, path: partner ? '/api/auth' : '/api/admin/auth', expires: expiresAt });
    const destination = partner ? '/vendor/external-bookings' : '/admin/external-bookings';
    res.set('Cache-Control', 'no-store').type('html').send(`<meta name="robots" content="noindex"><script>localStorage.setItem(${JSON.stringify(partner ? 'starvnt_external_access_token' : 'starvnt_admin_access_token')},${JSON.stringify(token)});location.replace(${JSON.stringify(destination)})</script>`);
  });
  site.use(express.static(resolve(output, 'site'))); site.get('*', (_req, res) => res.sendFile(resolve(output, 'site/index.html')));
  siteServer = site.listen(5248, '127.0.0.1');
  await Promise.all([apiServer, siteServer].map(server => new Promise((done, fail) => { server.once('listening', done); server.once('error', fail); })));
  const result = { environment: liveStorage ? 'Ephemeral MongoDB; synthetic records; actual private Cloudinary enabled' : 'Ephemeral MongoDB; synthetic records only; live providers disabled', partner: 'http://127.0.0.1:5248/__qa/partner', admin: 'http://127.0.0.1:5248/__qa/admin', restricted: 'http://127.0.0.1:5248/__qa/restricted', vendor: String(vendor._id), booking: String(booking._id), service: String(service._id), resources: [String(camera._id), String(crew._id)] };
  writeFileSync(resolve(output, 'preview.json'), JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
  async function close() { for (const server of [siteServer, apiServer]) server.close(); await Promise.all([externalConn.close(), adminConn.close()]); await mongo.stop(); process.exit(0); }
  process.once('SIGINT', close); process.once('SIGTERM', close);
} catch (error) {
  siteServer?.close(); apiServer?.close(); await Promise.allSettled([externalConn.close(), adminConn.close()]); await mongo?.stop(); throw error;
}
