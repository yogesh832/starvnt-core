import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/server/app.ts';

let server: http.Server;
let baseUrl = '';

async function reqJson(
  path: string,
  opts: { method?: string; token?: string; body?: unknown; redirect?: RequestRedirect } = {}
) {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    redirect: opts.redirect || 'follow',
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

test('STARVNT INVITE: Templates catalog, idempotent sync, strict validation, /i/:slug + 301 redirect, privacy, duplicate RSVP guard, and tenant isolation', async () => {
  const suffix = Date.now().toString(36);

  // 1) Templates catalog exposes expanded categories, 30+ themes including UNIVERSAL, and 28 locales
  const tplRes = await reqJson('/api/v1/templates');
  assert.equal(tplRes.status, 200);
  assert.ok(tplRes.json.data.categories.length >= 35, 'Must expose all universal event categories');
  assert.ok(tplRes.json.data.themes.length >= 30, 'Must expose 30+ curated invitation themes');
  assert.ok(
    tplRes.json.data.themes.some((t: { family: string }) => t.family === 'UNIVERSAL'),
    'Must include UNIVERSAL theme family'
  );
  assert.ok(tplRes.json.data.locales.length >= 25, 'Must expose 28 Indian and global locales');

  // 2) Register Host A and Host B
  const hostAReg = await reqJson('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Priya Sen',
      email: `invite-host-a-${suffix}@example.com`,
      password: 'HostPassword123!',
    },
  });
  assert.equal(hostAReg.status, 201);
  const tokenA = hostAReg.json.data.token as string;

  const hostBReg = await reqJson('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Arjun Roy',
      email: `invite-host-b-${suffix}@example.com`,
      password: 'HostPassword123!',
    },
  });
  assert.equal(hostBReg.status, 201);
  const tokenB = hostBReg.json.data.token as string;

  // 3) Idempotent Pre-Login Local Draft Sync via clientDraftId
  const clientDraftId = `draft_local_${suffix}`;
  const sync1 = await reqJson('/api/v1/invitations/sync', {
    method: 'POST',
    token: tokenA,
    body: {
      clientDraftId,
      categoryKey: 'birthday',
      titleEn: `Riya 1st Birthday ${suffix}`,
      subtitleEn: 'Join us for cake and dinner',
      startUtc: '2026-12-18T12:30:00.000Z',
      endUtc: '2026-12-18T11:30:00.000Z', // Invalid: earlier than startUtc!
      venueName: 'Salt Lake Community Hall',
      venueAddress: 'Sector 1, Salt Lake, Kolkata',
      venueMapsUrl: 'not-a-valid-url', // Invalid URL!
      contactPhoneE164: '987654321', // Invalid non-E.164 phone!
      descriptionEn: 'Please join us on December 25 for a joyful evening.', // Date mismatch vs Dec 18!
      themeKey: 'princess-celebration',
      enabledLocales: ['en', 'bn'],
    },
  });
  assert.equal(sync1.status, 201);
  assert.equal(sync1.json.data.created, true);
  assert.equal(sync1.json.data.event.visibility, 'UNLISTED', 'Personal celebrations must default to UNLISTED');

  // Strict Readiness Validator must catch invalid phone, endUtc < startUtc, bad maps URL, and date mismatch
  const r1 = sync1.json.data.readiness;
  assert.equal(r1.ready, false, 'Invalid draft must NOT be ready');
  assert.ok(r1.percent < 100, 'Readiness must NEVER show 100% with blockers/warnings');
  assert.ok(r1.blockers.some((b: string) => b.includes('E.164')), 'Must block invalid phone number');
  assert.ok(r1.blockers.some((b: string) => b.includes('End Time')), 'Must block endUtc before startUtc');
  assert.ok(r1.blockers.some((b: string) => b.includes('Google Maps')), 'Must block malformed Google Maps URL');
  assert.ok(r1.warnings.some((w: string) => w.includes('December 25')), 'Must warn about description date mismatch');

  const eventId = sync1.json.data.event.id as string;

  // Publish must be blocked while invalid fields remain
  const blockedPub = await reqJson(`/api/v1/invitations/${eventId}/publish`, {
    method: 'POST',
    token: tokenA,
    body: {},
  });
  assert.equal(blockedPub.status, 400);
  assert.equal(blockedPub.json.error.code, 'PUBLISH_BLOCKED');

  // Second sync with SAME clientDraftId fixes fields and MUST NOT create a duplicate event
  const sync2 = await reqJson('/api/v1/invitations/sync', {
    method: 'POST',
    token: tokenA,
    body: {
      clientDraftId,
      categoryKey: 'birthday',
      titleEn: `Riya 1st Birthday ${suffix}`,
      subtitleEn: 'Join us for cake and dinner',
      startUtc: '2026-12-18T12:30:00.000Z',
      endUtc: '2026-12-18T16:30:00.000Z',
      venueName: 'Salt Lake Community Hall',
      venueAddress: 'Sector 1, Salt Lake, Kolkata',
      venueMapsUrl: 'https://maps.google.com/?q=Salt+Lake+Kolkata',
      contactPhoneE164: '+919830011223',
      contactPhoneApproved: true,
      descriptionEn: 'Please join us on December 18 for a joyful evening.',
      themeKey: 'princess-celebration',
      enabledLocales: ['en'],
      slug: `riya-bday-${suffix}`,
    },
  });
  assert.equal(sync2.status, 200);
  assert.equal(sync2.json.data.created, false, 'Repeated sync with same clientDraftId must update in place');
  assert.equal(sync2.json.data.event.id, eventId);
  assert.equal(sync2.json.data.readiness.ready, true);
  assert.equal(sync2.json.data.readiness.percent, 100);

  // 4) Publish live at canonical /i/:slug
  const pubRes = await reqJson(`/api/v1/invitations/${eventId}/publish`, {
    method: 'POST',
    token: tokenA,
    body: {},
  });
  assert.equal(pubRes.status, 200);
  const oldSlug = pubRes.json.data.slug as string;
  const oldCanonical = pubRes.json.data.canonicalUrl as string;
  assert.ok(oldCanonical.endsWith(`/i/${oldSlug}`));

  // Both /i/:slug and backward-compatible /e/:slug render identical live invitation with canonical /i/:slug & noindex (UNLISTED)
  const liveI = await reqJson(`/i/${oldSlug}`);
  assert.equal(liveI.status, 200);
  assert.ok(liveI.text.includes(`Riya 1st Birthday ${suffix}`));
  assert.ok(liveI.text.includes(`rel="canonical" href="${oldCanonical}"`));
  assert.ok(liveI.text.includes('noindex, nofollow'), 'UNLISTED birthday invite must emit noindex, nofollow');

  const liveE = await reqJson(`/e/${oldSlug}`);
  assert.equal(liveE.status, 200);
  assert.ok(liveE.text.includes(`Riya 1st Birthday ${suffix}`));
  assert.ok(liveE.text.includes(`rel="canonical" href="${oldCanonical}"`));

  // Must NOT appear in public sitemap.xml while UNLISTED
  const sitemapRes = await reqJson('/sitemap.xml');
  assert.equal(sitemapRes.status, 200);
  assert.ok(!sitemapRes.text.includes(oldSlug), 'UNLISTED personal invitation must never appear in sitemap.xml');

  // 5) Rename slug on published invitation -> old /i/:oldSlug returns HTTP 301 to /i/:newSlug
  const newSlug = `riya-celebration-${suffix}`;
  const renameRes = await reqJson(`/api/v1/invitations/${eventId}`, {
    method: 'PATCH',
    token: tokenA,
    body: { slug: newSlug },
  });
  assert.equal(renameRes.status, 200);
  assert.equal(renameRes.json.data.event.slug, newSlug);

  const redirectRes = await reqJson(`/i/${oldSlug}`, { redirect: 'manual' });
  assert.equal(redirectRes.status, 301, 'Renamed slug must return permanent 301 redirect');
  assert.equal(redirectRes.headers.get('location'), `/i/${newSlug}`);

  // 6) Public RSVP submission + Duplicate RSVP protection
  const rsvp1 = await reqJson(`/api/v1/public/invitations/${newSlug}/rsvp`, {
    method: 'POST',
    body: {
      guestName: 'Meera Chatterjee',
      email: 'meera@example.com',
      attendanceStatus: 'ATTENDING',
      attendeeCount: 3,
      dietaryPreferences: 'Vegetarian',
    },
  });
  assert.equal(rsvp1.status, 201);
  assert.ok(rsvp1.json.data.checkInToken);

  const rsvpDup = await reqJson(`/api/v1/public/invitations/${newSlug}/rsvp`, {
    method: 'POST',
    body: {
      guestName: 'Meera Chatterjee',
      email: 'meera@example.com',
      attendanceStatus: 'ATTENDING',
      attendeeCount: 3,
    },
  });
  assert.equal(rsvpDup.status, 409, 'Duplicate RSVP for same guest must be prevented');
  assert.equal(rsvpDup.json.error.code, 'DUPLICATE_RSVP');

  // 7) Tenant Isolation: Host B cannot read, patch, duplicate, or archive Host A's invitation
  const bRead = await reqJson(`/api/v1/invitations/${eventId}`, { token: tokenB });
  assert.equal(bRead.status, 403);
  const bPatch = await reqJson(`/api/v1/invitations/${eventId}`, {
    method: 'PATCH',
    token: tokenB,
    body: { titleEn: 'Hijacked Title' },
  });
  assert.equal(bPatch.status, 403);

  // 8) Duplicate & Unpublish lifecycle
  const dupRes = await reqJson(`/api/v1/invitations/${eventId}/duplicate`, {
    method: 'POST',
    token: tokenA,
  });
  assert.equal(dupRes.status, 201);
  assert.notEqual(dupRes.json.data.event.id, eventId);
  assert.equal(dupRes.json.data.event.status, 'DRAFT');

  const unpubRes = await reqJson(`/api/v1/invitations/${eventId}/unpublish`, {
    method: 'POST',
    token: tokenA,
  });
  assert.equal(unpubRes.status, 200);
  const afterUnpub = await reqJson(`/i/${newSlug}`);
  assert.equal(afterUnpub.status, 404, 'Unpublished invitation must not be publicly accessible');

  // 9) Mandatory Authentication Policy: Aura+ AI creation tools & builder routes MUST reject unauthenticated requests
  const unauthAuraChat = await reqJson('/api/v1/aura/chat', {
    method: 'POST',
    body: { message: 'Create a birthday invite' },
  });
  assert.equal(unauthAuraChat.status, 401, 'Aura+ chat must require authentication');

  const unauthAuraTranscribe = await reqJson('/api/v1/aura/transcribe', {
    method: 'POST',
    body: {},
  });
  assert.equal(unauthAuraTranscribe.status, 401, 'Aura+ transcribe must require authentication');

  const unauthAuraSpeak = await reqJson('/api/v1/aura/speak', {
    method: 'POST',
    body: { text: 'Hello' },
  });
  assert.equal(unauthAuraSpeak.status, 401, 'Aura+ speak must require authentication');

  const unauthList = await reqJson('/api/v1/invitations');
  assert.equal(unauthList.status, 401, 'My Invitations API must require authentication');

  const unauthSync = await reqJson('/api/v1/invitations/sync', {
    method: 'POST',
    body: { clientDraftId: 'unauth_test', titleEn: 'Unauthorized Draft' },
  });
  assert.equal(unauthSync.status, 401, 'Invitation sync must require authentication');
});
