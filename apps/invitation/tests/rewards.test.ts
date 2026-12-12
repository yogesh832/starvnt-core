import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/server/app.ts';

let server: http.Server;
let baseUrl = '';

async function reqJson(
  path: string,
  opts: { method?: string; token?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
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
  return { status: res.status, headers: res.headers, json, text };
}

test.before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('STARVNT Welcome Rewards & Physical Office Lucky Coupon Campaign: end-to-end lifecycle, security, QR signature, and CSV safety', async () => {
  const suffix = Date.now().toString(36);

  // 1) Unauthenticated access is blocked on both customer & admin rewards endpoints
  const unauthCampaign = await reqJson('/api/rewards/campaigns/active');
  assert.equal(unauthCampaign.status, 401);
  const unauthAdmin = await reqJson('/api/admin/rewards/overview');
  assert.equal(unauthAdmin.status, 401);

  // 2) Initialize Super Admin and register Customer A & Customer B
  const adminSetup = await reqJson('/api/auth/admin-setup', {
    method: 'POST',
    body: {
      name: 'StarVnt Super Admin',
      email: `rewards-admin-${suffix}@starvnt.com`,
      password: 'AdminPassword123!',
    },
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.json.data.token as string;

  const custAReg = await reqJson('/api/auth/register', {
    method: 'POST',
    body: {
      name: '=SUM(1,2) Ananya Bose', // intentionally starts with '=' to test CSV formula-injection neutralization
      email: `rewards-cust-a-${suffix}@example.com`,
      phoneE164: '+919830011223',
      password: 'CustomerPassword123!',
    },
  });
  assert.equal(custAReg.status, 201);
  const tokenA = custAReg.json.data.token as string;

  const custBReg = await reqJson('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Sourav Dutta',
      email: `rewards-cust-b-${suffix}@example.com`,
      phoneE164: '+919830044556',
      password: 'CustomerPassword123!',
    },
  });
  assert.equal(custBReg.status, 201);
  const tokenB = custBReg.json.data.token as string;

  // Non-admin cannot access admin rewards panel
  const forbiddenAdmin = await reqJson('/api/admin/rewards/overview', { token: tokenA });
  assert.equal(forbiddenAdmin.status, 403);

  // 3) Verify seeded campaign starts PENDING_APPROVAL with exact Madhyamgram 700133 address & Near Kali Mandir landmark
  const activeRes = await reqJson('/api/rewards/campaigns/active', { token: tokenA });
  assert.equal(activeRes.status, 200);
  const campaign = activeRes.json.data.campaign;
  assert.ok(campaign, 'Seeded Office Lucky Coupon campaign must exist');
  assert.equal(campaign.campaignStatus, 'PENDING_APPROVAL');
  assert.equal(campaign.adminApproved, false);
  assert.equal(
    campaign.office.address,
    '448, Michael Nagar, Madhyamgram, Kolkata – 700133, West Bengal, India',
  );
  assert.equal(campaign.office.landmark, 'Near Kali Mandir');
  assert.equal(campaign.office.contactPhone, '+91 94038 91095');
  assert.equal(campaign.offers.length, 4);

  const selectedOffer = campaign.offers[0];

  // Verify Welcome Rewards 5.0 status before and after completion/skip
  const initialStatus = await reqJson('/api/rewards/welcome/status', { token: tokenA });
  assert.equal(initialStatus.status, 200);
  assert.equal(initialStatus.json.data.seen, false);
  assert.equal(initialStatus.json.data.hasClaimedCoupon, false);

  const completeRes = await reqJson('/api/rewards/welcome/complete', {
    method: 'POST',
    token: tokenA,
    body: { source: 'welcome_rewards_5', action: 'explored_and_continued' },
  });
  assert.equal(completeRes.status, 200);
  assert.equal(completeRes.json.data.completed, true);

  const skipRes = await reqJson('/api/rewards/welcome/skip', {
    method: 'POST',
    token: tokenB,
    body: { source: 'top_bar_skip' },
  });
  assert.equal(skipRes.status, 200);
  assert.equal(skipRes.json.data.skipped, true);

  // Mark welcome rewards seen & confirm /api/auth/me exposes welcomeRewardsSeenAt
  const seenRes = await reqJson('/api/rewards/seen', { method: 'POST', token: tokenA });
  assert.equal(seenRes.status, 200);
  assert.ok(seenRes.json.data.welcomeRewardsSeenAt);
  const meRes = await reqJson('/api/auth/me', { token: tokenA });
  assert.equal(meRes.status, 200);
  assert.ok(meRes.json.data.user.welcomeRewardsSeenAt);

  // 4) Claiming while PENDING_APPROVAL must be rejected (409 CAMPAIGN_NOT_ACTIVE)
  const blockedClaim = await reqJson('/api/rewards/coupons/claim', {
    method: 'POST',
    token: tokenA,
    body: { offerKey: selectedOffer.offerKey, locale: 'bn' },
  });
  assert.equal(blockedClaim.status, 409);
  assert.equal(blockedClaim.json.error.code, 'CAMPAIGN_NOT_ACTIVE');

  // Super Admin cannot activate without adminApproved: true
  const invalidActivate = await reqJson(`/api/admin/rewards/campaigns/${campaign.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { campaignStatus: 'ACTIVE', adminApproved: false },
  });
  assert.equal(invalidActivate.status, 400);
  assert.equal(invalidActivate.json.error.code, 'APPROVAL_REQUIRED');

  // 5) Super Admin approves & activates campaign and sets inventory cap on offer #0
  const activateRes = await reqJson(`/api/admin/rewards/campaigns/${campaign.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: {
      campaignStatus: 'ACTIVE',
      adminApproved: true,
      totalCouponInventory: 50,
    },
  });
  assert.equal(activateRes.status, 200);
  assert.equal(activateRes.json.data.campaign.campaignStatus, 'ACTIVE');
  assert.equal(activateRes.json.data.campaign.adminApproved, true);

  const offerCapRes = await reqJson(`/api/admin/rewards/offers/${selectedOffer.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { couponInventory: 2, isActive: true },
  });
  assert.equal(offerCapRes.status, 200);

  // 6) Customer A claims Lucky Coupon (plus concurrent duplicate request check)
  const [claim1, claim2] = await Promise.all([
    reqJson('/api/rewards/coupons/claim', {
      method: 'POST',
      token: tokenA,
      body: {
        offerKey: selectedOffer.offerKey,
        locale: 'bn',
        attribution: { utm_source: 'meta', utm_campaign: 'office_lucky_2026' },
      },
    }),
    reqJson('/api/rewards/coupons/claim', {
      method: 'POST',
      token: tokenA,
      body: {
        offerKey: selectedOffer.offerKey,
        locale: 'bn',
      },
    }),
  ]);
  assert.ok([200, 201].includes(claim1.status), `Unexpected claim1 status: ${claim1.status}`);
  assert.ok([200, 201].includes(claim2.status), `Unexpected claim2 status: ${claim2.status}`);
  const couponA = claim1.json.data.claim;
  assert.equal(couponA.claimReference, claim2.json.data.claim.claimReference, 'Concurrent duplicate claim must return same single personal coupon');
  assert.ok(couponA.claimReference.startsWith('SV-LC-'));
  assert.ok(couponA.qrPayloadSigned.startsWith('SVLC1|'));
  assert.ok(couponA.qrSvg.includes('<svg'));
  assert.ok(!couponA.qrPayloadSigned.includes(custAReg.json.data.user.email), 'QR payload must never include customer email');

  // Verify inventory incremented only once (not twice!)
  const postClaimOverview = await reqJson('/api/admin/rewards/overview', { token: adminToken });
  assert.equal(postClaimOverview.status, 200);
  assert.equal(postClaimOverview.json.data.metrics.totalClaims, 1);

  // 7) Strict ownership check: Customer B cannot view Customer A's coupon
  const idorCheck = await reqJson(`/api/rewards/coupons/${couponA.id}`, { token: tokenB });
  assert.equal(idorCheck.status, 403);

  // Digital scratch reveal blocked when digitalScratchAuthorized is false
  const scratchBlocked = await reqJson(`/api/rewards/coupons/${couponA.id}/scratch-reveal`, {
    method: 'POST',
    token: tokenA,
  });
  assert.equal(scratchBlocked.status, 403);

  // 8) Customer A books Madhyamgram Office Visit -> transitions coupon to OFFICE_VISIT_REQUESTED
  const visitRes = await reqJson('/api/rewards/office-visits', {
    method: 'POST',
    token: tokenA,
    body: {
      fullName: 'Ananya Bose',
      contactPhone: '+91 98300 11223',
      eventCategory: 'Wedding',
      preferredVisitDate: '2026-12-20',
      preferredTimeSlot: 'Afternoon (1:00 PM – 4:00 PM)',
      interestedOfferKey: selectedOffer.offerKey,
    },
  });
  assert.equal(visitRes.status, 201);
  const visitId = visitRes.json.data.visit.id as string;

  // Duplicate same-slot visit handled idempotently
  const dupVisitRes = await reqJson('/api/rewards/office-visits', {
    method: 'POST',
    token: tokenA,
    body: {
      fullName: 'Ananya Bose',
      contactPhone: '+91 98300 11223',
      eventCategory: 'Wedding',
      preferredVisitDate: '2026-12-20',
      preferredTimeSlot: 'Afternoon (1:00 PM – 4:00 PM)',
      interestedOfferKey: selectedOffer.offerKey,
    },
  });
  assert.equal(dupVisitRes.status, 200);
  assert.equal(dupVisitRes.json.data.duplicate, true);

  // 9) Customer A submits EMI inquiry and queries grounded Aura+ AI concierge
  const inqRes = await reqJson('/api/rewards/inquiries', {
    method: 'POST',
    token: tokenA,
    body: {
      leadSource: 'emi_inquiry',
      interestedService: 'Easy EMI Wedding Consultation',
      eventCategory: 'Bengali Wedding',
      eventDate: '2027-01-25',
      preferredContactMethod: 'CALL',
      contactPhone: '+91 98300 11223',
      message: 'Interested in flexible Easy EMI payment schedule for full wedding management in Kolkata.',
      marketingConsent: false,
    },
  });
  assert.equal(inqRes.status, 201);

  const auraRes = await reqJson('/api/rewards/aura-concierge', {
    method: 'POST',
    token: tokenA,
    body: {
      message: 'Where is the STARVNT office address and phone number?',
      locale: 'en',
    },
  });
  assert.equal(auraRes.status, 200);
  assert.ok(auraRes.json.data.reply.includes('448, Michael Nagar'));
  assert.ok(auraRes.json.data.reply.includes('700133'));
  assert.ok(auraRes.json.data.reply.includes('Near Kali Mandir'));
  assert.ok(auraRes.json.data.reply.includes('+91 94038 91095'));

  // Verify Welcome Rewards 5.0 /api/rewards/aura/chat alias for Digha/Puri/Darjeeling honeymoon query
  const auraAliasRes = await reqJson('/api/rewards/aura/chat', {
    method: 'POST',
    token: tokenA,
    body: {
      message: 'Tell me about the honeymoon package for Digha, Puri, and Darjeeling.',
      locale: 'en',
    },
  });
  assert.equal(auraAliasRes.status, 200);
  assert.ok(auraAliasRes.json.data.reply.includes('Digha'));
  assert.ok(auraAliasRes.json.data.reply.includes('Puri'));
  assert.ok(auraAliasRes.json.data.reply.includes('Darjeeling'));

  // 10) Super Admin verifies tampered vs authentic QR payload (read-only lookup)
  const tamperedQr = await reqJson('/api/admin/rewards/verify-qr', {
    method: 'POST',
    token: adminToken,
    body: { qrOrReference: `${couponA.qrPayloadSigned}TAMPERED` },
  });
  assert.equal(tamperedQr.status, 400);
  assert.equal(tamperedQr.json.error.code, 'INVALID_QR_SIGNATURE');

  const validQr = await reqJson('/api/admin/rewards/verify-qr', {
    method: 'POST',
    token: adminToken,
    body: { qrOrReference: couponA.qrPayloadSigned },
  });
  assert.equal(validQr.status, 200);
  assert.equal(validQr.json.data.signatureVerified, true);
  assert.equal(validQr.json.data.claim.status, 'OFFICE_VISIT_REQUESTED');

  // 11) Staff explicit transitions: OFFICE_VISIT_REQUESTED -> VERIFIED -> REWARD_ASSIGNED -> REDEEMED
  const stepVerify = await reqJson(`/api/admin/rewards/claims/${couponA.id}/transition`, {
    method: 'POST',
    token: adminToken,
    body: { nextStatus: 'VERIFIED' },
  });
  assert.equal(stepVerify.status, 200);
  assert.equal(stepVerify.json.data.claim.status, 'VERIFIED');

  const stepAssign = await reqJson(`/api/admin/rewards/claims/${couponA.id}/transition`, {
    method: 'POST',
    token: adminToken,
    body: {
      nextStatus: 'REWARD_ASSIGNED',
      assignedRewardTitle: 'FREE Pre + Post Wedding Shoot (Verified Physical Scratch Card #019)',
      assignedRewardNotes: 'Verified at Madhyamgram desk',
    },
  });
  assert.equal(stepAssign.status, 200);
  assert.equal(stepAssign.json.data.claim.status, 'REWARD_ASSIGNED');

  const stepRedeem = await reqJson(`/api/admin/rewards/claims/${couponA.id}/transition`, {
    method: 'POST',
    token: adminToken,
    body: { nextStatus: 'REDEEMED' },
  });
  assert.equal(stepRedeem.status, 200);
  assert.equal(stepRedeem.json.data.claim.status, 'REDEEMED');

  // Repeat redemption is strictly blocked (409 ALREADY_REDEEMED)
  const repeatRedeem = await reqJson(`/api/admin/rewards/claims/${couponA.id}/transition`, {
    method: 'POST',
    token: adminToken,
    body: { nextStatus: 'REDEEMED' },
  });
  assert.equal(repeatRedeem.status, 409);
  assert.equal(repeatRedeem.json.error.code, 'ALREADY_REDEEMED');

  // Confirm visit + inspect live aggregated funnel metrics + download formula-safe CSV
  const confirmVisit = await reqJson(`/api/admin/rewards/visits/${visitId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'VISITED' },
  });
  assert.equal(confirmVisit.status, 200);

  const finalOverview = await reqJson('/api/admin/rewards/overview', { token: adminToken });
  assert.equal(finalOverview.status, 200);
  assert.equal(finalOverview.json.data.metrics.totalClaims, 1);
  assert.equal(finalOverview.json.data.metrics.verifiedClaims, 1);
  assert.equal(finalOverview.json.data.metrics.redeemedClaims, 1);
  assert.equal(finalOverview.json.data.metrics.officeVisitRequests, 1);
  assert.equal(finalOverview.json.data.metrics.confirmedVisits, 1);
  assert.equal(finalOverview.json.data.metrics.totalInquiries, 1);
  assert.equal(finalOverview.json.data.metrics.welcomeCompletedCount, 1);
  assert.equal(finalOverview.json.data.metrics.welcomeSkippedCount, 1);

  const csvRes = await reqJson('/api/admin/rewards/export.csv', { token: adminToken });
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.text.includes('Claim Reference,Status,Customer Name'));
  assert.ok(csvRes.text.includes(`"'=SUM(1,2) Ananya Bose"`), 'CSV formula injection must be neutralized with leading quote');
});
