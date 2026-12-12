import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/server/db.ts';
import { createApp } from '../src/server/app.ts';
import { maskProtectedData, restoreProtectedData } from '../src/server/auraAiService.ts';

let server: http.Server;
let baseUrl = '';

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

test('1. Protected Data Placeholder Engine preserves dates, times, URLs, phones, emails & currency', () => {
  const sample =
    'Join us on 2027-02-14 at 7:30 PM IST. Tickets ₹2,500 at https://example.com/pass or contact +919800001111 / desk@example.com.';
  const { masked, tokens } = maskProtectedData(sample);
  assert.ok(tokens.size >= 5, 'Should mask at least 5 protected tokens');
  assert.ok(!masked.includes('https://example.com/pass'));
  assert.ok(!masked.includes('+919800001111'));
  const { restored, intact } = restoreProtectedData(masked, tokens);
  assert.equal(intact, true);
  assert.equal(restored, sample);

  const corrupted = restoreProtectedData(masked.replace('[[PROTECTED_0]]', ''), tokens);
  assert.equal(corrupted.intact, false, 'Must detect dropped protected token');
});

test('2. Full EventVerse AI End-to-End Flow: Multi-Event, Incremental Outdated Translations, Atomic Snapshots, RTL SSR, Shared Capacity, GuestVerse & Phase 2 Check-In Gate', async () => {
  const suffix = crypto.randomBytes(4).toString('hex');
  const emailA = `ev-client-a-${suffix}@example.com`;
  const emailB = `ev-client-b-${suffix}@example.com`;
  const adminEmail = `ev-admin-${suffix}@example.com`;

  // Register Client A & Client B
  const regA = await reqJson('/api/auth/register', {
    method: 'POST',
    body: { name: 'Organizer A', email: emailA, password: 'Password123!' },
  });
  assert.equal(regA.status, 201);
  const tokenA = regA.json.data.token as string;
  const userAId = regA.json.data.user.id as string;

  const regB = await reqJson('/api/auth/register', {
    method: 'POST',
    body: { name: 'Organizer B', email: emailB, password: 'Password123!' },
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.json.data.token as string;
  const userBId = regB.json.data.user.id as string;

  // Create a Super Admin user directly in DB and log in
  const pwHash = await bcrypt.hash('AdminPass123!', 10);
  const adminUser = await prisma.user.create({
    data: { name: 'EventVerse Admin', email: adminEmail, passwordHash: pwHash, role: 'SUPER_ADMIN', emailVerified: true },
  });
  const loginAdmin = await reqJson('/api/auth/login', {
    method: 'POST',
    body: { email: adminEmail, password: 'AdminPass123!' },
  });
  assert.equal(loginAdmin.status, 200);
  const adminToken = loginAdmin.json.data.token as string;

  const customCatKey = `gala-test-${suffix}`;
  try {
    // 2a. Super Admin registers a custom event category dynamically without code changes
    const catRes = await reqJson('/api/admin/categories', {
      method: 'POST',
      token: adminToken,
      body: {
        key: customCatKey,
        group: 'CUSTOM',
        label: 'Charity Gala Night',
        description: 'Custom admin category test',
        rsvpMode: 'PERSONAL_RSVP',
      },
    });
    assert.equal(catRes.status, 201);
    const pubMeta = await reqJson('/api/v1/public/meta');
    assert.equal(pubMeta.status, 200);
    assert.ok(pubMeta.json.data.categories.some((c: any) => c.key === customCatKey));

    // 2b. Client A creates a Corporate Conference event
    const slug = `summit-${suffix}`;
    const created = await reqJson('/api/v1/events', {
      method: 'POST',
      token: tokenA,
      body: {
        categoryKey: 'corporate-conference',
        titleEn: 'Global Tech Summit 2027',
        subtitleEn: 'Leadership & Engineering Conference',
        venueName: 'Convention Hall A',
        startUtc: '2027-06-15T09:00:00.000Z',
        desiredSlug: slug,
        categoryData: { organizationName: 'Apex Systems', businessObjective: 'Annual engineering summit' },
      },
    });
    assert.equal(created.status, 201);
    const eventId = created.json.data.event.id as string;

    // 2c. Multi-tenant isolation: Client B cannot read or patch Client A's event
    const forbiddenRead = await reqJson(`/api/v1/events/${eventId}`, { token: tokenB });
    assert.equal(forbiddenRead.status, 404);

    // 2d. Add manual Bengali & Arabic (RTL) translations + Glossary lock
    const trBnTitle = await reqJson(`/api/v1/events/${eventId}/translations/manual`, {
      method: 'POST',
      token: tokenA,
      body: { locale: 'bn', fieldKey: 'title', sourceText: 'Global Tech Summit 2027', approvedText: 'গ্লোবাল টেক সামিট ২০২৭' },
    });
    assert.equal(trBnTitle.status, 201);

    const trBnSub = await reqJson(`/api/v1/events/${eventId}/translations/manual`, {
      method: 'POST',
      token: tokenA,
      body: { locale: 'bn', fieldKey: 'subtitle', sourceText: 'Leadership & Engineering Conference', approvedText: 'নেতৃত্ব ও প্রকৌশল সম্মেলন' },
    });
    assert.equal(trBnSub.status, 201);

    const trArTitle = await reqJson(`/api/v1/events/${eventId}/translations/manual`, {
      method: 'POST',
      token: tokenA,
      body: { locale: 'ar', fieldKey: 'title', sourceText: 'Global Tech Summit 2027', approvedText: 'قمة التكنولوجيا العالمية ٢٠٢٧' },
    });
    assert.equal(trArTitle.status, 201);

    const gloss = await reqJson(`/api/v1/events/${eventId}/glossary`, {
      method: 'POST',
      token: tokenA,
      body: { locale: 'bn', sourceTerm: 'Apex Systems', approvedSpelling: 'অ্যাপেক্স সিস্টেমস' },
    });
    assert.equal(gloss.status, 201);

    // 2e. Incremental Translation Invalidation: edit ONLY titleEn -> title becomes OUTDATED, subtitle stays APPROVED
    const patchRes = await reqJson(`/api/v1/events/${eventId}`, {
      method: 'PATCH',
      token: tokenA,
      body: { titleEn: 'Global Tech Summit 2027 Edition', rsvpCapacity: 3 },
    });
    assert.equal(patchRes.status, 200);
    assert.deepEqual(patchRes.json.data.outdatedFieldKeys, ['title']);

    const wsCheck = await reqJson(`/api/v1/events/${eventId}`, { token: tokenA });
    const bnTitleRow = wsCheck.json.data.event.translations.find((t: any) => t.locale === 'bn' && t.fieldKey === 'title');
    const bnSubRow = wsCheck.json.data.event.translations.find((t: any) => t.locale === 'bn' && t.fieldKey === 'subtitle');
    assert.equal(bnTitleRow.status, 'OUTDATED');
    assert.equal(bnSubRow.status, 'APPROVED');

    // Approve Bengali & Arabic translations before publishing v1
    await reqJson(`/api/v1/events/${eventId}/translations/approve`, { method: 'POST', token: tokenA, body: { locale: 'bn' } });
    await reqJson(`/api/v1/events/${eventId}/translations/approve`, { method: 'POST', token: tokenA, body: { locale: 'ar' } });

    // 2f. Publish Revision v1 & verify draft isolation on live SSR
    const pub1 = await reqJson(`/api/v1/events/${eventId}/publish`, { method: 'POST', token: tokenA, body: { note: 'Initial launch' } });
    assert.equal(pub1.status, 200);
    assert.equal(pub1.json.data.publishedRevision, 1);

    // Edit draft title without publishing — live SSR must still serve v1 snapshot!
    await reqJson(`/api/v1/events/${eventId}`, { method: 'PATCH', token: tokenA, body: { titleEn: 'UNPUBLISHED DRAFT TITLE' } });
    const liveEn = await fetch(`${baseUrl}/e/${slug}/en`);
    assert.equal(liveEn.status, 200);
    const liveEnHtml = await liveEn.text();
    assert.ok(liveEnHtml.includes('Global Tech Summit 2027 Edition'));
    assert.ok(!liveEnHtml.includes('UNPUBLISHED DRAFT TITLE'));

    // Verify Bengali SSR and Arabic RTL SSR
    const liveBn = await fetch(`${baseUrl}/e/${slug}/bn`);
    const liveBnHtml = await liveBn.text();
    assert.ok(liveBnHtml.includes('গ্লোবাল টেক সামিট ২০২৭'));

    const liveAr = await fetch(`${baseUrl}/e/${slug}/ar`);
    const liveArHtml = await liveAr.text();
    assert.ok(liveArHtml.includes('dir="rtl"'));
    assert.ok(liveArHtml.includes('قمة التكنولوجيا العالمية ٢٠٢٧'));

    // Publish v2 then Rollback to v1
    const pub2 = await reqJson(`/api/v1/events/${eventId}/publish`, { method: 'POST', token: tokenA, body: { note: 'Second release' } });
    assert.equal(pub2.json.data.publishedRevision, 2);
    const wsAfterPub2 = await reqJson(`/api/v1/events/${eventId}`, { token: tokenA });
    const rev1 = wsAfterPub2.json.data.event.revisions.find((r: any) => r.revisionNum === 1);
    const rollbackRes = await reqJson(`/api/v1/events/${eventId}/rollback`, {
      method: 'POST',
      token: tokenA,
      body: { revisionId: rev1.id },
    });
    assert.equal(rollbackRes.status, 200);
    const liveAfterRollback = await (await fetch(`${baseUrl}/e/${slug}/en`)).text();
    assert.ok(liveAfterRollback.includes('Global Tech Summit 2027 Edition'));

    // 2g. GuestVerse Personalized Opaque Invite Token
    const guestRes = await reqJson(`/api/v1/events/${eventId}/guests`, {
      method: 'POST',
      token: tokenA,
      body: {
        fullName: 'Dr. Elena Rostova',
        guestGroup: 'VIP',
        preferredLocale: 'en',
        seatingLabel: 'Front Row A1',
        hotelInfo: 'Grand Tower Suite 402',
      },
    });
    assert.equal(guestRes.status, 201);
    const inviteToken = guestRes.json.data.guest.inviteToken as string;
    const guestSsr = await (await fetch(`${baseUrl}/e/${slug}?invite=${inviteToken}`)).text();
    assert.ok(guestSsr.includes('Dr. Elena Rostova'));
    assert.ok(guestSsr.includes('Front Row A1'));

    // 2h. Shared Atomic Cross-Locale Capacity Enforcement (capacity = 3)
    const rsvp1 = await reqJson(`/api/v1/public/events/${slug}/rsvp`, {
      method: 'POST',
      body: { guestName: 'Delegate One', attendanceStatus: 'ATTENDING', attendeeCount: 2, submittedLocale: 'en' },
    });
    assert.equal(rsvp1.status, 201);
    const checkInToken = rsvp1.json.data.checkInToken as string;

    // Attempting 2 more seats from Bengali locale exceeds capacity 3 -> 409!
    const rsvpOver = await reqJson(`/api/v1/public/events/${slug}/rsvp`, {
      method: 'POST',
      body: { guestName: 'Delegate Two', attendanceStatus: 'ATTENDING', attendeeCount: 2, submittedLocale: 'bn' },
    });
    assert.equal(rsvpOver.status, 409);
    assert.equal(rsvpOver.json.error.code, 'CAPACITY_EXCEEDED');

    // Attempting exact remaining 1 seat from Arabic locale succeeds -> 201!
    const rsvpExact = await reqJson(`/api/v1/public/events/${slug}/rsvp`, {
      method: 'POST',
      body: { guestName: 'Delegate Three', attendanceStatus: 'ATTENDING', attendeeCount: 1, submittedLocale: 'ar' },
    });
    assert.equal(rsvpExact.status, 201);

    // 2i. Ticket-style check-in is deferred in the Phase 1 release
    const ci1 = await reqJson(`/api/v1/events/${eventId}/check-in`, {
      method: 'POST',
      token: tokenA,
      body: { checkInToken },
    });
    assert.equal(ci1.status, 404);
    assert.equal(ci1.json.error.code, 'FEATURE_DEFERRED');

    const ciDup = await reqJson(`/api/v1/events/${eventId}/check-in`, {
      method: 'POST',
      token: tokenA,
      body: { checkInToken },
    });
    assert.equal(ciDup.status, 404);
    assert.equal(ciDup.json.error.code, 'FEATURE_DEFERRED');

    // 2j. Calendar .ics Export
    const icsRes = await fetch(`${baseUrl}/api/v1/public/events/${slug}/calendar.ics?locale=en`);
    assert.equal(icsRes.status, 200);
    const icsBody = await icsRes.text();
    assert.ok(icsBody.includes('BEGIN:VCALENDAR'));
    assert.ok(icsBody.includes('Global Tech Summit 2027 Edition'));
  } finally {
    // Cleanup test fixtures completely so DB stays spotless
    await prisma.eventCategoryConfig.deleteMany({ where: { key: customCatKey } });
    await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId, adminUser.id] } } });
  }
});
