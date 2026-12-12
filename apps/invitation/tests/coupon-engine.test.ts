import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/server/app.ts';
import { prisma } from '../src/server/db.ts';
import { computeAuthorizedDiscountMinor } from '../src/server/services/couponEngineService.ts';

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

test('Coupon discount engine uses exact integer paise math, caps, and never alters free ₹0 invitations', () => {
  // Percentage discount with cap: 30% of ₹100,000 (10_000_000 paise) = ₹30,000, capped at ₹20,000
  const capped = computeAuthorizedDiscountMinor({
    originalAmountMinor: 10_000_000,
    discountType: 'PERCENT',
    discountValue: 30,
    maximumDiscountMinor: 2_000_000,
    minBookingMinor: null,
  });
  assert.equal(capped.eligible, true);
  assert.equal(capped.computation.discountAmountMinor, 2_000_000);
  assert.equal(capped.computation.finalPayableMinor, 8_000_000);

  // Fixed minor discount cannot exceed base amount (never negative payable)
  const fixedOver = computeAuthorizedDiscountMinor({
    originalAmountMinor: 500_000,
    discountType: 'FIXED_MINOR',
    discountValue: 900_000,
    maximumDiscountMinor: null,
    minBookingMinor: null,
  });
  assert.equal(fixedOver.eligible, true);
  assert.equal(fixedOver.computation.discountAmountMinor, 500_000);
  assert.equal(fixedOver.computation.finalPayableMinor, 0);

  // Free ₹0 invitation remains strictly 0 paise and ineligible for paid coupons
  const freeZero = computeAuthorizedDiscountMinor({
    originalAmountMinor: 0,
    discountType: 'PERCENT',
    discountValue: 100,
    maximumDiscountMinor: null,
    minBookingMinor: null,
  });
  assert.equal(freeZero.eligible, false);
  assert.equal(freeZero.computation.discountAmountMinor, 0);
  assert.equal(freeZero.computation.finalPayableMinor, 0);
});

test('STARVNT Welcome Rewards 4.0 Smart Coupon Application, Validation, Concurrency & Admin Lifecycle', async () => {
  const suffix = Date.now().toString(36);

  // 1) Unauthenticated calls are rejected
  const unauthValidate = await reqJson('/api/rewards/coupons/validate', {
    method: 'POST',
    body: { code: 'SV-TEST-0001' },
  });
  assert.equal(unauthValidate.status, 401);

  // 2) Setup Super Admin + 3 customers
  const adminSetup = await reqJson('/api/auth/admin-setup', {
    method: 'POST',
    body: {
      name: 'Coupon Engine Admin',
      email: `ce-admin-${suffix}@starvnt.com`,
      password: 'AdminPassword123!',
    },
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.json.data.token as string;

  const makeCustomer = async (label: string) => {
    const r = await reqJson('/api/auth/register', {
      method: 'POST',
      body: {
        name: `Customer ${label}`,
        email: `ce-cust-${label}-${suffix}@example.com`,
        phoneE164: '+919830012345',
        password: 'CustomerPassword123!',
      },
    });
    assert.equal(r.status, 201);
    return r.json.data.token as string;
  };

  const tokenA = await makeCustomer('a');
  const tokenB = await makeCustomer('b');
  const tokenC = await makeCustomer('c');

  // Non-admin cannot issue coupon codes
  const forbiddenIssue = await reqJson('/api/admin/rewards/codes', {
    method: 'POST',
    token: tokenA,
    body: { title: 'Unauthorized Code' },
  });
  assert.equal(forbiddenIssue.status, 403);

  // 3) Activate seeded campaign via Super Admin
  const overview0 = await reqJson('/api/admin/rewards/overview', { token: adminToken });
  assert.equal(overview0.status, 200);
  const campaignId = overview0.json.data.campaign.id as string;
  assert.ok(campaignId);

  const activate = await reqJson(`/api/admin/rewards/campaigns/${campaignId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { adminApproved: true, campaignStatus: 'ACTIVE' },
  });
  assert.equal(activate.status, 200);

  // 4) Issue a single-use cryptographic coupon code and verify DB stores only hash + preview (never plaintext)
  const issueSingle = await reqJson('/api/admin/rewards/codes', {
    method: 'POST',
    token: adminToken,
    body: {
      quantity: 1,
      prefix: 'SVW',
      couponType: 'PERCENTAGE',
      title: '30% OFF Full Wedding Package',
      rewardDescription: 'Valid on full STARVNT wedding management packages.',
      eligibleCategories: ['Wedding', 'Reception'],
      discountType: 'PERCENT',
      discountValue: 30,
      maximumDiscountMinor: 5_000_000,
      usageLimit: 1,
      officeVerificationRequired: true,
    },
  });
  assert.equal(issueSingle.status, 201);
  const issuedSingle = issueSingle.json.data.issuedCodes[0];
  assert.ok(issuedSingle.code);
  assert.ok(issuedSingle.id);
  assert.notEqual(issuedSingle.preview, issuedSingle.code);

  const dbCodeRow = await prisma.couponCode.findUnique({ where: { id: issuedSingle.id } });
  assert.ok(dbCodeRow);
  assert.notEqual(dbCodeRow.codeDigest, issuedSingle.code, 'Plaintext coupon code must never be stored in DB');
  assert.ok(!JSON.stringify(dbCodeRow).includes(issuedSingle.code), 'Plaintext code must not appear anywhere in DB row');

  // 5) Validate invalid code returns safe non-enumerating structured INVALID outcome
  const invalidRes = await reqJson('/api/rewards/coupons/validate', {
    method: 'POST',
    token: tokenA,
    body: { code: 'SV-FAKE-9999' },
  });
  assert.equal(invalidRes.status, 200);
  assert.equal(invalidRes.json.data.valid, false);
  assert.equal(invalidRes.json.data.statusCode, 'INVALID');

  // 6) Validate valid code (case-insensitive / trimmed)
  const validRes = await reqJson('/api/rewards/coupons/validate', {
    method: 'POST',
    token: tokenA,
    body: { code: `  ${issuedSingle.code.toLowerCase()}  ` },
  });
  assert.equal(validRes.status, 200);
  assert.equal(validRes.json.data.valid, true);
  assert.equal(validRes.json.data.coupon.title, '30% OFF Full Wedding Package');
  assert.equal(validRes.json.data.coupon.officeVerificationRequired, true);

  // 7) Concurrency race: Customer A and Customer B race to apply a usageLimit=1 coupon simultaneously
  const [raceA, raceB] = await Promise.all([
    reqJson('/api/rewards/coupons/apply', {
      method: 'POST',
      token: tokenA,
      body: { code: issuedSingle.code },
    }),
    reqJson('/api/rewards/coupons/apply', {
      method: 'POST',
      token: tokenB,
      body: { code: issuedSingle.code },
    }),
  ]);

  const statuses = [raceA.status, raceB.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 409], 'Exactly one concurrent applicant must succeed on usageLimit=1');

  const winnerToken = raceA.status === 201 ? tokenA : tokenB;
  const winnerApp = (raceA.status === 201 ? raceA : raceB).json.data.application;
  assert.ok(winnerApp.id);

  // 8) Duplicate apply by same winner user is safely idempotent (does NOT increment usageCount again)
  const dupWinner = await reqJson('/api/rewards/coupons/apply', {
    method: 'POST',
    token: winnerToken,
    body: { code: issuedSingle.code },
  });
  assert.equal(dupWinner.status, 200);
  assert.equal(dupWinner.json.data.alreadyApplied, true);
  assert.equal(dupWinner.json.data.statusCode, 'ALREADY_APPLIED');
  const afterDupRow = await prisma.couponCode.findUnique({ where: { id: issuedSingle.id } });
  assert.equal(afterDupRow?.usageCount, 1, 'Duplicate apply must never double-increment usageCount');

  // 9) Expired coupon is rejected
  const pastIso = new Date(Date.now() - 86_400_000).toISOString();
  const issueExpired = await reqJson('/api/admin/rewards/codes', {
    method: 'POST',
    token: adminToken,
    body: {
      quantity: 1,
      couponType: 'OFFICE_VOUCHER',
      title: 'Expired Voucher',
      validUntil: pastIso,
      usageLimit: 5,
    },
  });
  assert.equal(issueExpired.status, 201);
  const expiredCode = issueExpired.json.data.issuedCodes[0].code as string;

  const expiredApply = await reqJson('/api/rewards/coupons/apply', {
    method: 'POST',
    token: tokenC,
    body: { code: expiredCode },
  });
  assert.equal(expiredApply.status, 409);
  assert.equal(expiredApply.json.data.statusCode, 'EXPIRED');

  // 10) Deactivated coupon is rejected
  const issuePause = await reqJson('/api/admin/rewards/codes', {
    method: 'POST',
    token: adminToken,
    body: {
      quantity: 1,
      couponType: 'FREE_SERVICE',
      title: 'Pause Test Coupon',
      usageLimit: 5,
    },
  });
  assert.equal(issuePause.status, 201);
  const pauseId = issuePause.json.data.issuedCodes[0].id as string;
  const pauseCode = issuePause.json.data.issuedCodes[0].code as string;

  const pausePatch = await reqJson(`/api/admin/rewards/codes/${pauseId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { isActive: false },
  });
  assert.equal(pausePatch.status, 200);

  const pausedApply = await reqJson('/api/rewards/coupons/apply', {
    method: 'POST',
    token: tokenC,
    body: { code: pauseCode },
  });
  assert.equal(pausedApply.status, 409);
  assert.equal(pausedApply.json.data.statusCode, 'CAMPAIGN_UNAVAILABLE');

  // 11) Office visit booking linked to applied coupon + wallet inspection
  const visitRes = await reqJson(`/api/rewards/coupons/${winnerApp.id}/office-visit`, {
    method: 'POST',
    token: winnerToken,
    body: {
      fullName: 'Madhyamgram Guest',
      contactPhone: '+919830012345',
      preferredVisitDate: '2026-12-20',
      preferredTimeSlot: 'Afternoon (2 PM – 5 PM)',
      notes: 'Visiting near Kali Mandir',
    },
  });
  assert.equal(visitRes.status, 201);

  const walletRes = await reqJson('/api/rewards/my-coupons', { token: winnerToken });
  assert.equal(walletRes.status, 200);
  assert.equal(walletRes.json.data.applications.length, 1);
  assert.equal(walletRes.json.data.applications[0].maskedReference, issuedSingle.preview);

  // 12) Admin lifecycle transitions: VERIFIED -> REWARD_ASSIGNED -> REDEEMED, then double redeem blocked
  const t1 = await reqJson(`/api/admin/rewards/applications/${winnerApp.id}/transition`, {
    method: 'POST',
    token: adminToken,
    body: { nextStatus: 'VERIFIED' },
  });
  assert.equal(t1.status, 200);
  assert.equal(t1.json.data.application.status, 'VERIFIED');

  const t2 = await reqJson(`/api/admin/rewards/applications/${winnerApp.id}/transition`, {
    method: 'POST',
    token: adminToken,
    body: {
      nextStatus: 'REWARD_ASSIGNED',
      assignedRewardTitle: '30% Wedding Package Benefit Approved',
      assignedRewardNotes: 'Verified physically at 448, Michael Nagar, Madhyamgram.',
    },
  });
  assert.equal(t2.status, 200);

  const t3 = await reqJson(`/api/admin/rewards/applications/${winnerApp.id}/transition`, {
    method: 'POST',
    token: adminToken,
    body: { nextStatus: 'REDEEMED' },
  });
  assert.equal(t3.status, 200);
  assert.equal(t3.json.data.application.status, 'REDEEMED');

  const doubleRedeem = await reqJson(`/api/admin/rewards/applications/${winnerApp.id}/transition`, {
    method: 'POST',
    token: adminToken,
    body: { nextStatus: 'REDEEMED' },
  });
  assert.equal(doubleRedeem.status, 409);

  // 13) Free invitation creation remains 100% independent and ₹0 without any coupon
  const freeInvite = await reqJson('/api/v1/events', {
    method: 'POST',
    token: tokenC,
    body: {
      categoryKey: 'wedding',
      titleEn: 'Free Invitation Without Coupon',
      venueName: 'Kolkata Heritage Hall',
    },
  });
  assert.equal(freeInvite.status, 201);
});
