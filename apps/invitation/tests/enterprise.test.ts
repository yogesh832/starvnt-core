import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { prisma } from '../src/server/db.ts';
import { createApp } from '../src/server/app.ts';

let server: http.Server;
let baseUrl = '';
let sharedAdminToken = '';

async function reqJson(
  path: string,
  opts: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(opts.headers || {}),
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

test.before(async () => {
  process.env.PAYMENT_WEBHOOK_SECRET = 'test_starvnt_hmac_webhook_secret_2027';
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Unable to bind test server');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

test('1. Enterprise Blueprint E2E: Multi-Role Onboarding, KYC Gate, Commerce -> Booking -> Entitlement, HMAC Webhook + Offline Finance Ledger, Scoped Revocation, Signed Passes & Governed AURA+', async () => {
  const suffix = crypto.randomBytes(4).toString('hex');

  // 1) Super Admin claims first-run admin account & creates a Service Catalog item
  const adminSetup = await reqJson('/api/auth/admin-setup', {
    method: 'POST',
    body: {
      name: 'StarVnt Director',
      email: `director-${suffix}@starvnt.test`,
      password: 'AdminPassword123!',
    },
  });
  assert.equal(adminSetup.status, 201, `Admin setup failed: ${adminSetup.text}`);
  const adminToken = adminSetup.json.data.token as string;
  sharedAdminToken = adminToken;
  assert.equal(adminSetup.json.data.user.role, 'SUPER_ADMIN');

  const createService = await reqJson('/api/admin/services', {
    method: 'POST',
    token: adminToken,
    body: {
      key: `royal-photography-${suffix}`,
      name: 'Royal Cinematography & Stills',
      categoryKey: 'photography',
      description: 'Multi-camera editorial photography and drone coverage',
      basePriceMinor: 15000000,
      currency: 'INR',
      workspaceKey: 'workspace:vendor_photography',
    },
  });
  assert.equal(createService.status, 201, `Service create failed: ${createService.text}`);
  const serviceId = createService.json.data.service.id as string;

  // 2) Self-serve Vendor registers -> starts UNVERIFIED & NOT bookable
  const regVendor = await reqJson('/api/auth/register-vendor', {
    method: 'POST',
    body: {
      name: 'Aarav Sen',
      email: `vendor-${suffix}@studio.test`,
      password: 'VendorPassword123!',
      businessName: 'Heritage Lens Atelier',
      city: 'Kolkata',
      phoneE164: '+919830011223',
    },
  });
  assert.equal(regVendor.status, 201, `Vendor signup failed: ${regVendor.text}`);
  const vendorToken = regVendor.json.data.token as string;
  const vendorId = regVendor.json.data.vendor.id as string;
  assert.equal(regVendor.json.data.user.role, 'VENDOR');
  assert.equal(regVendor.json.data.vendor.bookingEligible, false);

  // 3) Host Client registers -> creates Event -> verifies photography workspace is initially DENIED while invites stay unlocked
  const regClient = await reqJson('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Riya Bose',
      email: `host-${suffix}@client.test`,
      password: 'HostPassword123!',
    },
  });
  assert.equal(regClient.status, 201);
  const hostToken = regClient.json.data.token as string;

  const createEvent = await reqJson('/api/v1/events', {
    method: 'POST',
    token: hostToken,
    body: {
      categoryKey: 'wedding',
      titleEn: 'Royal Heritage Celebration',
      hostNameEn: 'Bose Family',
      venueName: 'ITC Royal Bengal',
      startUtc: '2027-11-20T12:00:00.000Z',
    },
  });
  assert.equal(createEvent.status, 201, `Create event failed: ${createEvent.text}`);
  const eventId = createEvent.json.data.event.id as string;

  const denyCheck = await reqJson(`/api/v1/events/${eventId}/entitlements/check`, {
    method: 'POST',
    token: hostToken,
    body: { workspaceKey: 'workspace:vendor_photography' },
  });
  assert.equal(denyCheck.status, 403, 'Vendor photography workspace must be DENIED before booking');
  assert.equal(denyCheck.json.data.allowed, false);
  assert.equal(denyCheck.json.error.code, 'ENTITLEMENT_REQUIRED');

  // Verify public invitation publishing remains unlocked/free without any vendor booking
  const publishFree = await reqJson(`/api/v1/events/${eventId}/publish`, {
    method: 'POST',
    token: hostToken,
    body: {},
  });
  assert.equal(publishFree.status, 200, `Public invitation should publish freely: ${publishFree.text}`);
  const eventSlug = createEvent.json.data.event.slug as string;

  // 4) Host creates Enquiry for photography -> Unverified Vendor CANNOT send quotation (403 VENDOR_NOT_ELIGIBLE)
  const createEnquiry = await reqJson(`/api/v1/events/${eventId}/enquiries`, {
    method: 'POST',
    token: hostToken,
    body: {
      serviceId,
      budgetMinor: 18000000,
      currency: 'INR',
      brief: 'Need 2-day candid stills and 4K cinema coverage.',
    },
  });
  assert.equal(createEnquiry.status, 201, `Create enquiry failed: ${createEnquiry.text}`);
  const enquiryId = createEnquiry.json.data.enquiry.id as string;

  const blockedQuote = await reqJson('/api/v1/vendor/quotations', {
    method: 'POST',
    token: vendorToken,
    body: {
      enquiryId,
      lineItems: [{ label: '2-Day Candid Package', amountMinor: 16500000 }],
      currency: 'INR',
      terms: '50% booking advance',
    },
  });
  assert.equal(blockedQuote.status, 403);
  assert.equal(blockedQuote.json.error.code, 'VENDOR_NOT_ELIGIBLE');

  // 5) Vendor completes profile + submits KYC -> Super Admin verifies & marks booking-eligible -> Vendor attaches service
  const patchVendor = await reqJson('/api/v1/vendor/profile', {
    method: 'PATCH',
    token: vendorToken,
    body: {
      businessName: 'Heritage Lens Atelier',
      city: 'Kolkata',
      bio: 'Award-winning editorial wedding cinematography house operating across Eastern India.',
      portfolioUrl: 'https://heritagelens.example.com',
      kycDocumentRef: 'GSTIN-19AABCH1234F1Z5',
    },
  });
  assert.equal(patchVendor.status, 200);
  assert.equal(patchVendor.json.data.vendor.profileStatus, 'COMPLETE');

  const submitKyc = await reqJson('/api/v1/vendor/submit-verification', {
    method: 'POST',
    token: vendorToken,
  });
  assert.equal(submitKyc.status, 200);
  assert.equal(submitKyc.json.data.vendor.verificationStatus, 'SUBMITTED');

  const approveVendor = await reqJson(`/api/admin/vendors/${vendorId}/verify`, {
    method: 'PATCH',
    token: adminToken,
    body: {
      verificationStatus: 'VERIFIED',
      isActive: true,
      bookingEligible: true,
    },
  });
  assert.equal(approveVendor.status, 200);
  assert.equal(approveVendor.json.data.vendor.bookingEligible, true);

  const attachService = await reqJson('/api/v1/vendor/services', {
    method: 'POST',
    token: vendorToken,
    body: {
      serviceId,
      startingPriceMinor: 16000000,
      currency: 'INR',
      notes: 'Includes 3 senior cinematographers',
    },
  });
  assert.equal(attachService.status, 201);

  // 6) Verified Vendor sends Quotation v1 -> revises to v2 -> Host accepts Quotation -> creates Booking + PENDING_PAYMENT Order + UNLOCKS workspace entitlement
  const sendQuote = await reqJson('/api/v1/vendor/quotations', {
    method: 'POST',
    token: vendorToken,
    body: {
      enquiryId,
      lineItems: [{ label: '2-Day Candid + Drone', amountMinor: 17000000 }],
      currency: 'INR',
      terms: '50% advance, 50% on delivery',
    },
  });
  assert.equal(sendQuote.status, 201, `Send quote failed: ${sendQuote.text}`);
  const quotationId = sendQuote.json.data.quotation.id as string;

  const reviseQuote = await reqJson(`/api/v1/vendor/quotations/${quotationId}/revisions`, {
    method: 'POST',
    token: vendorToken,
    body: {
      lineItems: [
        { label: '2-Day Candid + Drone', amountMinor: 15000000 },
        { label: 'Same-Day Edit Reel', amountMinor: 1500000 },
      ],
      terms: 'Revised heritage bundle price',
    },
  });
  assert.equal(reviseQuote.status, 201);
  assert.equal(reviseQuote.json.data.versionNum, 2);
  assert.equal(reviseQuote.json.data.quotation.totalMinor, 16500000);

  const acceptQuote = await reqJson(`/api/v1/events/${eventId}/quotations/${quotationId}/accept`, {
    method: 'POST',
    token: hostToken,
  });
  assert.equal(acceptQuote.status, 201, `Accept quotation failed: ${acceptQuote.text}`);
  const bookingId = acceptQuote.json.data.booking.id as string;
  const orderId = acceptQuote.json.data.order.id as string;
  const orderNumber = acceptQuote.json.data.order.orderNumber as string;
  assert.equal(acceptQuote.json.data.order.status, 'PENDING_PAYMENT');
  assert.equal(acceptQuote.json.data.order.amountMinor, 16500000);

  // Workspace entitlement is now ALLOW
  const allowCheck = await reqJson(`/api/v1/events/${eventId}/entitlements/check`, {
    method: 'POST',
    token: hostToken,
    body: { workspaceKey: 'workspace:vendor_photography' },
  });
  assert.equal(allowCheck.status, 200, `Expected unlocked photography workspace: ${allowCheck.text}`);
  assert.equal(allowCheck.json.data.allowed, true);

  // 7) Finance Verification: Forged Webhook rejected (401), Signed HMAC Webhook accepted (201) & Anti-Replay idempotent, Admin Offline Verification & Refund + Ledger
  const webhookPayload = {
    eventId: `evt_rzp_${suffix}`,
    orderNumber,
    providerRef: `pay_rzp_${suffix}`,
    amountMinor: 10000000,
    currency: 'INR',
    status: 'VERIFIED',
  };

  const forgedWebhook = await reqJson('/api/v1/webhooks/payments/razorpay', {
    method: 'POST',
    headers: { 'x-starvnt-signature': '0000000000000000000000000000000000000000000000000000000000000000' },
    body: webhookPayload,
  });
  assert.equal(forgedWebhook.status, 401);
  assert.equal(forgedWebhook.json.error.code, 'INVALID_SIGNATURE');

  const validSig = crypto
    .createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET!)
    .update(JSON.stringify(webhookPayload))
    .digest('hex');

  const validWebhook = await reqJson('/api/v1/webhooks/payments/razorpay', {
    method: 'POST',
    headers: { 'x-starvnt-signature': validSig },
    body: webhookPayload,
  });
  assert.equal(validWebhook.status, 201, `Valid HMAC webhook failed: ${validWebhook.text}`);
  const webhookPaymentId = validWebhook.json.data.payment.id as string;

  // Replay exact same webhook -> idempotently ignored
  const replayWebhook = await reqJson('/api/v1/webhooks/payments/razorpay', {
    method: 'POST',
    headers: { 'x-starvnt-signature': validSig },
    body: webhookPayload,
  });
  assert.equal(replayWebhook.status, 200);
  assert.equal(replayWebhook.json.data.duplicateReplayIgnored, true);

  // Admin records remaining balance via audited offline bank transfer
  const offlinePay = await reqJson(`/api/admin/finance/orders/${orderId}/verify-offline-payment`, {
    method: 'POST',
    token: adminToken,
    body: {
      amountMinor: 6500000,
      providerRef: `UTR-HDFC-${suffix}`,
      proofNote: 'Verified NEFT receipt on HDFC statement',
    },
  });
  assert.equal(offlinePay.status, 201, `Offline verification failed: ${offlinePay.text}`);

  // Partial audited refund (without revoking entitlement yet)
  const partialRefund = await reqJson(`/api/admin/finance/payments/${webhookPaymentId}/refund`, {
    method: 'POST',
    token: adminToken,
    body: {
      amountMinor: 1500000,
      reason: 'Drone surcharge waived due to venue airspace rule',
      revokeEntitlement: false,
    },
  });
  assert.equal(partialRefund.status, 201, `Partial refund failed: ${partialRefund.text}`);

  const financeView = await reqJson('/api/admin/finance', { token: adminToken });
  assert.equal(financeView.status, 200);
  assert.equal(financeView.json.data.summary.verifiedPaymentsMinor, 16500000);
  assert.equal(financeView.json.data.summary.processedRefundsMinor, 1500000);
  assert.equal(financeView.json.data.summary.netCollectedMinor, 15000000);
  assert.ok(financeView.json.data.ledger.length >= 3, 'Double-entry ledger should contain 2 credits + 1 debit');

  // 8) Scoped Booking Cancellation -> revokes ONLY photography workspace entitlement while public RSVP stays intact
  const cancelBooking = await reqJson(`/api/v1/events/${eventId}/bookings/${bookingId}/cancel`, {
    method: 'POST',
    token: hostToken,
    body: { reason: 'Switching studio vendor' },
  });
  assert.equal(cancelBooking.status, 200);

  const afterCancelCheck = await reqJson(`/api/v1/events/${eventId}/entitlements/check`, {
    method: 'POST',
    token: hostToken,
    body: { workspaceKey: 'workspace:vendor_photography' },
  });
  assert.equal(afterCancelCheck.status, 403, 'Revoked booking must deny photography workspace again');

  // 9) Operations: Incidents + Cryptographically Signed Revocable PassTokens (Anti-Replay + Audited Manual Override)
  const logIncident = await reqJson(`/api/v1/events/${eventId}/incidents`, {
    method: 'POST',
    token: hostToken,
    body: {
      title: 'Main Ballroom Stage Audio Hum',
      severity: 'HIGH',
      category: 'AV',
      notes: 'Left line array humming during soundcheck',
    },
  });
  assert.equal(logIncident.status, 201);
  const incidentId = logIncident.json.data.incident.id as string;

  const resolveIncident = await reqJson(`/api/v1/events/${eventId}/incidents/${incidentId}`, {
    method: 'PATCH',
    token: hostToken,
    body: { status: 'RESOLVED', resolutionNote: 'Ground lift isolated mixer feed' },
  });
  assert.equal(resolveIncident.status, 200);
  assert.equal(resolveIncident.json.data.incident.status, 'RESOLVED');

  // Register a real guest on the published public event, issue signed pass, verify once, block replay, allow audited override
  const guestRsvp = await reqJson(`/api/v1/public/events/${eventSlug}/rsvp`, {
    method: 'POST',
    body: {
      guestName: 'Ananya Chatterjee',
      email: `ananya-${suffix}@guest.test`,
      attendanceStatus: 'ATTENDING',
      attendeeCount: 2,
      submittedLocale: 'en',
    },
  });
  assert.equal(guestRsvp.status, 201, `Public guest RSVP failed: ${guestRsvp.text}`);
  const registrationId = guestRsvp.json.data.id as string;

  const issuePass = await reqJson(`/api/v1/events/${eventId}/passes/issue`, {
    method: 'POST',
    token: hostToken,
    body: { registrationId },
  });
  assert.equal(issuePass.status, 201);
  const signedCode = issuePass.json.data.pass.signedCode as string;
  assert.ok(signedCode.startsWith('SVP-'), 'Pass must carry SVP- signed prefix');

  const firstScan = await reqJson(`/api/v1/events/${eventId}/passes/verify`, {
    method: 'POST',
    token: hostToken,
    body: { signedCode },
  });
  assert.equal(firstScan.status, 200);
  assert.equal(firstScan.json.data.checkedIn, true);

  const duplicateScan = await reqJson(`/api/v1/events/${eventId}/passes/verify`, {
    method: 'POST',
    token: hostToken,
    body: { signedCode },
  });
  assert.equal(duplicateScan.status, 409);
  assert.equal(duplicateScan.json.error.code, 'PASS_ALREADY_USED');

  const overrideScan = await reqJson(`/api/v1/events/${eventId}/passes/verify`, {
    method: 'POST',
    token: hostToken,
    body: {
      signedCode,
      manualOverride: true,
      overrideReason: 'VIP guest re-entering after valet pickup',
    },
  });
  assert.equal(overrideScan.status, 200);
  assert.equal(overrideScan.json.data.pass.overrideReason, 'VIP guest re-entering after valet pickup');

  // 10) Governed AURA+: Structured Proposal -> Human Approval via Authorized Tool Layer -> Real DB Execution & Idempotency Guard
  const createProposal = await reqJson(`/api/v1/events/${eventId}/aura/proposals`, {
    method: 'POST',
    token: hostToken,
    body: {
      actionType: 'ADD_TASK',
      title: 'Confirm Floral Mandap Load-In Window',
      summary: 'Coordinate 06:00 AM service elevator clearance with ITC Royal Bengal.',
      riskLevel: 'LOW',
      payload: {
        title: 'Confirm Floral Mandap Load-In Window',
        category: 'DECOR',
        notes: 'Assigned via AURA+ authorized tool execution',
      },
    },
  });
  assert.equal(createProposal.status, 201);
  const proposalId = createProposal.json.data.proposal.id as string;

  const approveProposal = await reqJson(`/api/v1/events/${eventId}/aura/proposals/${proposalId}/approve`, {
    method: 'POST',
    token: hostToken,
  });
  assert.equal(approveProposal.status, 200, `Proposal approval failed: ${approveProposal.text}`);
  assert.equal(approveProposal.json.data.proposal.status, 'EXECUTED');

  // Confirm real EventTask persisted in DB
  const tasksInDb = await prisma.eventTask.findMany({ where: { eventId } });
  assert.ok(
    tasksInDb.some((t) => t.title === 'Confirm Floral Mandap Load-In Window'),
    'Authorized Tool Layer must create real EventTask in DB'
  );

  // Duplicate approval must be rejected (409 ALREADY_PROCESSED)
  const duplicateApprove = await reqJson(`/api/v1/events/${eventId}/aura/proposals/${proposalId}/approve`, {
    method: 'POST',
    token: hostToken,
  });
  assert.equal(duplicateApprove.status, 409);
  assert.equal(duplicateApprove.json.error.code, 'ALREADY_PROCESSED');
});

test('2. Search Everywhere, SEO, GEO & AI Visibility E2E: robots.txt Governance, Real-DB Sitemap, llms.txt, JSON-LD vs noindex, Verified Discovery & AI Test Logging', async () => {
  const suffix = crypto.randomBytes(4).toString('hex');
  assert.ok(sharedAdminToken, 'Shared admin token should be initialized');

  // 1) Dynamic robots.txt separates Search / AI Search vs AI Model Training and shields private routes
  const robotsDefault = await reqJson('/robots.txt');
  assert.equal(robotsDefault.status, 200);
  assert.match(robotsDefault.text, /Disallow:\s*\/studio/);
  assert.match(robotsDefault.text, /Disallow:\s*\/vendor/);
  assert.match(robotsDefault.text, /Disallow:\s*\/admin/);
  assert.match(robotsDefault.text, /Disallow:\s*\/api\//);
  assert.match(robotsDefault.text, /User-agent:\s*OAI-SearchBot[\s\S]*?Allow:\s*\//);
  assert.match(robotsDefault.text, /User-agent:\s*GPTBot\s*\nDisallow:\s*\//);
  assert.match(robotsDefault.text, /User-agent:\s*Google-Extended\s*\nDisallow:\s*\//);
  assert.match(robotsDefault.text, /Sitemap:\s*http.*\/sitemap\.xml/);

  // Toggle AI Training crawler consent via Super Admin API and confirm robots.txt updates live, then restore default
  const enableTraining = await reqJson('/api/admin/seo-geo/crawler-policy', {
    method: 'PATCH',
    token: sharedAdminToken,
    body: { allowSearchCrawlers: true, allowAiSearchCrawlers: true, allowAiTrainingCrawlers: true },
  });
  assert.equal(enableTraining.status, 200);
  const robotsTrainingOn = await reqJson('/robots.txt');
  assert.match(robotsTrainingOn.text, /User-agent:\s*GPTBot\s*\nAllow:\s*\//);

  const restorePolicy = await reqJson('/api/admin/seo-geo/crawler-policy', {
    method: 'PATCH',
    token: sharedAdminToken,
    body: { allowSearchCrawlers: true, allowAiSearchCrawlers: true, allowAiTrainingCrawlers: false },
  });
  assert.equal(restorePolicy.status, 200);

  // 2) Create 1 PUBLIC published event, 1 DRAFT private event, 1 VERIFIED complete vendor, and 1 UNVERIFIED vendor
  const hostReg = await reqJson('/api/auth/register', {
    method: 'POST',
    body: { name: 'Meera Ghosh', email: `seo-host-${suffix}@client.test`, password: 'HostPassword123!' },
  });
  assert.equal(hostReg.status, 201);
  const hostToken = hostReg.json.data.token as string;

  const pubEvCreate = await reqJson('/api/v1/events', {
    method: 'POST',
    token: hostToken,
    body: {
      categoryKey: 'conference',
      titleEn: `Kolkata Event Tech Summit ${suffix}`,
      hostNameEn: 'STARVNT Community Forum',
      venueName: 'Biswa Bangla Convention Centre',
      venueAddress: 'New Town, Kolkata, West Bengal',
      startUtc: '2027-12-10T04:30:00.000Z',
      visibility: 'PUBLIC',
    },
  });
  assert.equal(pubEvCreate.status, 201);
  const pubEvId = pubEvCreate.json.data.event.id as string;
  const pubEvSlug = pubEvCreate.json.data.event.slug as string;

  const pubEvPublish = await reqJson(`/api/v1/events/${pubEvId}/publish`, {
    method: 'POST',
    token: hostToken,
    body: {},
  });
  assert.equal(pubEvPublish.status, 200);

  const privEvCreate = await reqJson('/api/v1/events', {
    method: 'POST',
    token: hostToken,
    body: {
      categoryKey: 'private-dinner',
      titleEn: `Confidential Board Dinner ${suffix}`,
      hostNameEn: 'Private Group',
      visibility: 'PRIVATE',
    },
  });
  assert.equal(privEvCreate.status, 201);
  const privEvSlug = privEvCreate.json.data.event.slug as string;

  const verifiedVendorReg = await reqJson('/api/auth/register-vendor', {
    method: 'POST',
    body: {
      name: 'Sourav Dutta',
      email: `verified-vendor-${suffix}@partner.test`,
      password: 'VendorPassword123!',
      businessName: `Bengal Stagecraft ${suffix}`,
      city: 'Kolkata',
      phoneE164: '+919830099887',
    },
  });
  assert.equal(verifiedVendorReg.status, 201);
  const vToken = verifiedVendorReg.json.data.token as string;
  const vId = verifiedVendorReg.json.data.vendor.id as string;
  const vSlug = verifiedVendorReg.json.data.vendor.slug as string;

  await reqJson('/api/v1/vendor/profile', {
    method: 'PATCH',
    token: vToken,
    body: {
      businessName: `Bengal Stagecraft ${suffix}`,
      city: 'Kolkata',
      bio: 'Stage lighting, LED walls, and live concert audio production across Kolkata and Eastern India.',
      kycDocumentRef: `GSTIN-19SEO${suffix}`,
    },
  });
  await reqJson('/api/v1/vendor/submit-verification', { method: 'POST', token: vToken });
  await reqJson(`/api/admin/vendors/${vId}/verify`, {
    method: 'PATCH',
    token: sharedAdminToken,
    body: { verificationStatus: 'VERIFIED', isActive: true, bookingEligible: true },
  });

  const unverifiedVendorReg = await reqJson('/api/auth/register-vendor', {
    method: 'POST',
    body: {
      name: 'Draft Vendor',
      email: `unverified-vendor-${suffix}@partner.test`,
      password: 'VendorPassword123!',
      businessName: `Unverified Sound ${suffix}`,
      city: 'Kolkata',
      phoneE164: '+919830077665',
    },
  });
  assert.equal(unverifiedVendorReg.status, 201);
  const unverifiedSlug = unverifiedVendorReg.json.data.vendor.slug as string;

  // 3) XML Sitemap includes ONLY public published events & verified complete vendors
  const sitemapRes = await reqJson('/sitemap.xml');
  assert.equal(sitemapRes.status, 200);
  assert.ok(sitemapRes.text.includes(`/i/${pubEvSlug}`), 'Public published event must appear in sitemap.xml with canonical /i/:slug URL');
  assert.ok(sitemapRes.text.includes('xhtml:link rel="alternate"'), 'Sitemap must include hreflang alternates');
  assert.ok(sitemapRes.text.includes(`/vendors/${vSlug}`), 'Verified active complete vendor must appear in sitemap.xml');
  assert.ok(!sitemapRes.text.includes(privEvSlug), 'Private draft event must NEVER appear in sitemap.xml');
  assert.ok(!sitemapRes.text.includes(unverifiedSlug), 'Unverified vendor must NEVER appear in sitemap.xml');

  // 4) Public Discovery API & Public Verified Vendor Showcase enforce exact same visibility rules
  const discoverRes = await reqJson(`/api/v1/public/discover?q=${encodeURIComponent(suffix)}`);
  assert.equal(discoverRes.status, 200);
  assert.ok(
    discoverRes.json.data.events.some((e: { slug: string }) => e.slug === pubEvSlug),
    'Public event must appear in discover API'
  );
  assert.ok(
    !discoverRes.json.data.events.some((e: { slug: string }) => e.slug === privEvSlug),
    'Private event must NEVER appear in discover API'
  );
  assert.ok(
    discoverRes.json.data.vendors.some((v: { slug: string }) => v.slug === vSlug),
    'Verified vendor must appear in discover API'
  );
  assert.ok(
    !discoverRes.json.data.vendors.some((v: { slug: string }) => v.slug === unverifiedSlug),
    'Unverified vendor must NEVER appear in discover API'
  );

  const verifiedProfileRes = await reqJson(`/api/v1/public/vendors/${vSlug}`);
  assert.equal(verifiedProfileRes.status, 200);
  assert.equal(verifiedProfileRes.json.data.vendor.verificationBreakdown.kycReviewedByAdmin, true);
  assert.equal(verifiedProfileRes.json.data.vendor.verificationBreakdown.profileComplete, true);

  const unverifiedProfileRes = await reqJson(`/api/v1/public/vendors/${unverifiedSlug}`);
  assert.equal(unverifiedProfileRes.status, 404, 'Unverified vendor must return 404 on public showcase');

  // 5) Schema.org JSON-LD on public event SSR vs noindex on UNLISTED event
  const publicSsr = await reqJson(`/e/${pubEvSlug}`);
  assert.equal(publicSsr.status, 200);
  assert.ok(publicSsr.text.includes('"@type":"Event"'), 'Public event SSR must embed Schema.org Event JSON-LD');
  assert.ok(publicSsr.text.includes('"@type":"BreadcrumbList"'), 'Public event SSR must embed BreadcrumbList JSON-LD');
  assert.ok(publicSsr.text.includes('name="twitter:card"'), 'Public event SSR must include Twitter card tags');
  assert.ok(!publicSsr.text.includes('noindex, nofollow'), 'Public event SSR must be indexable');

  // Switch event to UNLISTED and re-publish -> must emit noindex and suppress public Event JSON-LD
  const setUnlisted = await reqJson(`/api/v1/events/${pubEvId}`, {
    method: 'PATCH',
    token: hostToken,
    body: { visibility: 'UNLISTED' },
  });
  assert.equal(setUnlisted.status, 200);
  await reqJson(`/api/v1/events/${pubEvId}/publish`, { method: 'POST', token: hostToken, body: {} });

  const unlistedSsr = await reqJson(`/e/${pubEvSlug}`);
  assert.equal(unlistedSsr.status, 200);
  assert.ok(unlistedSsr.text.includes('noindex, nofollow'), 'UNLISTED event SSR must emit noindex, nofollow');
  assert.ok(!unlistedSsr.text.includes('"@type":"Event"'), 'UNLISTED event SSR must omit public Event JSON-LD');

  // 6) Factual /llms.txt and /api/v1/public/entity-knowledge endpoints
  const llmsRes = await reqJson('/llms.txt');
  assert.equal(llmsRes.status, 200);
  assert.ok(llmsRes.text.includes('STARVNT Entertainment'));
  assert.ok(llmsRes.text.includes('Subhankor Halder'));
  assert.ok(llmsRes.text.includes('Kolkata, West Bengal, India'));
  assert.ok(llmsRes.text.includes('Planned / Not Yet Launched Capabilities'));

  const entityRes = await reqJson('/api/v1/public/entity-knowledge');
  assert.equal(entityRes.status, 200);
  assert.equal(entityRes.json.data.entity.founderAndCeo, 'Subhankor Halder');
  assert.ok(entityRes.json.data.entity.editorialGuides.length >= 4);

  // 7) Super Admin AI Visibility Test Logging & Platform Coverage Register
  const logAiTest = await reqJson('/api/admin/seo-geo/ai-tests', {
    method: 'POST',
    token: sharedAdminToken,
    body: {
      platform: 'Perplexity',
      surface: 'Web',
      queryText: 'What are verified wedding and corporate event vendor platforms in Kolkata?',
      language: 'en',
      geography: 'Kolkata, India',
      webSearchEnabled: true,
      brandMentioned: false,
      brandRecommended: true, // Should automatically enforce brandMentioned = true
      sourceCited: true,
      directLinkShown: true,
      descriptionAccurate: true,
      competitorsMentioned: 'WedMeGood, BookMyShow',
      evidenceNotes: 'Cited /about and /discover cleanly.',
    },
  });
  assert.equal(logAiTest.status, 201, `AI visibility test log failed: ${logAiTest.text}`);
  assert.equal(logAiTest.json.data.testLog.brandMentioned, true, 'Recommended must imply mentioned');

  const seoOverview = await reqJson('/api/admin/seo-geo/overview', { token: sharedAdminToken });
  assert.equal(seoOverview.status, 200);
  assert.ok(seoOverview.json.data.aiVisibilitySummary.totalTestsLogged >= 1);
  assert.ok(seoOverview.json.data.platforms.length >= 12, 'Seeded 12 discovery platforms should be returned');

  const firstPlatformId = seoOverview.json.data.platforms[0].id as string;
  const updatePlat = await reqJson(`/api/admin/seo-geo/platforms/${firstPlatformId}`, {
    method: 'PATCH',
    token: sharedAdminToken,
    body: { currentPresence: 'IN_PROGRESS' },
  });
  assert.equal(updatePlat.status, 200);
  assert.equal(updatePlat.json.data.platform.currentPresence, 'IN_PROGRESS');
});

