import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/server/app.ts';
import { prisma } from '../src/server/db.ts';
import { BENGALI_WEDDING_THEMES } from '../src/server/themes.ts';

// Valid 1x1 PNG binary (signature + IHDR + IDAT + IEND)
const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

let server: http.Server;
let baseUrl = '';

async function apiJson(
  urlPath: string,
  options: { method?: string; body?: unknown; token?: string; cookie?: string } = {}
) {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.cookie) headers.Cookie = options.cookie;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

describe('STARVNT Wedding Storybook — Production Acceptance Suite', () => {
  let clientAToken = '';
  let clientBToken = '';
  let superAdminToken = '';
  let clientASlug = '';
  let clientAAssetId = '';
  let clientAAssetUrl = '';
  let clientAAssetStorageKey = '';
  let ceremonyId = '';
  let blessingId = '';
  let clientBAssetStorageKey = '';
  let clientAUserId = '';

  before(async () => {
    // Seed the 8 authentic Bengali themes ONLY (zero fake couple records)
    for (let i = 0; i < BENGALI_WEDDING_THEMES.length; i++) {
      const t = BENGALI_WEDDING_THEMES[i];
      await prisma.weddingTheme.upsert({
        where: { key: t.key },
        update: {},
        create: {
          key: t.key,
          nameBn: t.nameBn,
          nameEn: t.nameEn,
          descriptionBn: t.descriptionBn,
          descriptionEn: t.descriptionEn,
          motifStyle: t.motifStyle,
          paletteJson: JSON.stringify(t.palette),
          sortOrder: i,
          isActive: true,
        },
      });
    }

    const app = await createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await prisma.$disconnect();
    // Clean up test uploaded files if any remain
    const uploadDir = path.resolve(process.cwd(), 'uploads');
    if (clientAAssetStorageKey) {
      const fp = path.join(uploadDir, clientAAssetStorageKey);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    const testDbPath = path.resolve(process.cwd(), 'prisma/test.db');
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  });

  it('1. Client A registers and receives a completely blank workspace (zero fake names, dates, or RSVPs)', async () => {
    const reg = await apiJson('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Subhajit Chatterjee',
        email: 'subhajit.client@example.org',
        phoneE164: '+919830123456',
        desiredSlug: 'chatterjee-banerjee-2027',
        password: 'StrongPassword#2027',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.ok, true);
    clientAToken = reg.json.data.token;
    clientASlug = reg.json.data.weddingSlug;
    clientAUserId = reg.json.data.user.id;
    assert.equal(clientASlug, 'chatterjee-banerjee-2027');

    const ws = await apiJson('/api/studio/wedding', { token: clientAToken });
    assert.equal(ws.status, 200);
    assert.equal(ws.json.data.wedding.brideNameBn, '');
    assert.equal(ws.json.data.wedding.groomNameBn, '');
    assert.equal(ws.json.data.wedding.weddingDateUtc, null);
    assert.equal(ws.json.data.wedding.rsvps.length, 0);
    assert.equal(ws.json.data.metrics.visits, 0);
    assert.equal(ws.json.data.readiness.ready, false);

    // Publish MUST fail closed while blank
    const blocked = await apiJson('/api/studio/wedding/publish', { method: 'POST', token: clientAToken });
    assert.equal(blocked.status, 422);
    assert.equal(blocked.json.error.code, 'PUBLISH_BLOCKED');
  });

  it('2. Client A saves real bilingual wedding details, ceremonies, and love story — persists across re-login', async () => {
    const patch = await apiJson('/api/studio/wedding', {
      method: 'PATCH',
      token: clientAToken,
      body: {
        brideNameBn: 'অমৃতা বন্দ্যোপাধ্যায়',
        brideNameEn: 'Amrita Banerjee',
        brideParentsBn: 'শ্রী অশোক ও শ্রীমতী মালা বন্দ্যোপাধ্যায়ের কন্যা',
        groomNameBn: 'শুভজিৎ চট্টোপাধ্যায়',
        groomNameEn: 'Subhajit Chatterjee',
        groomParentsBn: 'শ্রী প্রদীপ ও শ্রীমতী সুমিত্রা চট্টোপাধ্যায়ের পুত্র',
        weddingDateUtc: '2027-02-14T13:30:00.000Z',
        lagnaTextBn: 'সন্ধ্যা ৭:৪৫ থেকে রাত ৯:১৫',
        venueNameBn: 'বালিগঞ্জ কালচারাল ভবন',
        venueNameEn: 'Ballygunge Cultural Hall',
        venueAddressBn: '৫২ বালিগঞ্জ সার্কুলার রোড, কলকাতা ৭০০০১৯',
        venueAddressEn: '52 Ballygunge Circular Road, Kolkata 700019',
        venueMapsUrl: 'https://maps.google.com/?q=Ballygunge+Kolkata',
        familyPhoneE164: '+919830123456',
        familyPhoneApproved: true,
        invitationMessageBn: 'আমাদের এই শুভ বিবাহে আপনার সপরিবার উপস্থিতি ও আশীর্বাদ একান্ত কাম্য।',
      },
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.json.data.readiness.ready, true);

    const cer = await apiJson('/api/studio/ceremonies', {
      method: 'POST',
      token: clientAToken,
      body: {
        ceremonyType: 'SHUBHO_BIBAHO',
        titleBn: 'শুভ বিবাহ',
        titleEn: 'Shubho Bibaho',
        eventDateUtc: '2027-02-14T13:30:00.000Z',
        venueNameBn: 'বালিগঞ্জ কালচারাল ভবন',
        venueNameEn: 'Ballygunge Cultural Hall',
      },
    });
    assert.equal(cer.status, 201);
    ceremonyId = cer.json.data.ceremony.id;

    // Logout & re-login verify persistence
    const login = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: 'subhajit.client@example.org', password: 'StrongPassword#2027' },
    });
    assert.equal(login.status, 200);
    clientAToken = login.json.data.token;

    const reloaded = await apiJson('/api/studio/wedding', { token: clientAToken });
    assert.equal(reloaded.json.data.wedding.brideNameBn, 'অমৃতা বন্দ্যোপাধ্যায়');
    assert.equal(reloaded.json.data.wedding.events.length, 1);
  });

  it('3. Media upload verifies magic bytes, updates focal point, and blocks public access while DRAFT', async () => {
    const fd = new FormData();
    fd.append('file', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'couple-portrait.png');
    fd.append('category', 'COUPLE');
    fd.append('captionBn', 'আমাদের বিশেষ মুহূর্ত');

    const upRes = await fetch(`${baseUrl}/api/studio/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${clientAToken}`, 'X-Requested-With': 'XMLHttpRequest' },
      body: fd,
    });
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    clientAAssetId = upJson.data.asset.id;
    clientAAssetUrl = upJson.data.asset.url;
    clientAAssetStorageKey = upJson.data.asset.storageKey;

    // Reject spoofed file (text pretending to be PNG)
    const spoofFd = new FormData();
    spoofFd.append('file', new Blob([Buffer.from('not-a-real-png')], { type: 'image/png' }), 'fake.png');
    spoofFd.append('category', 'GALLERY');
    const spoofRes = await fetch(`${baseUrl}/api/studio/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${clientAToken}`, 'X-Requested-With': 'XMLHttpRequest' },
      body: spoofFd,
    });
    assert.equal(spoofRes.status, 400);

    // Unauthenticated public request to DRAFT wedding media must be blocked (403)
    const unauthMedia = await fetch(`${baseUrl}${clientAAssetUrl}`);
    assert.equal(unauthMedia.status, 403);

    // Owner can view their own draft media
    const ownerMedia = await fetch(`${baseUrl}${clientAAssetUrl}`, {
      headers: { Authorization: `Bearer ${clientAToken}` },
    });
    assert.equal(ownerMedia.status, 200);

    // Update focal point
    const focal = await apiJson(`/api/studio/media/${clientAAssetId}`, {
      method: 'PATCH',
      token: clientAToken,
      body: { focalX: 42, focalY: 28 },
    });
    assert.equal(focal.status, 200);
    assert.equal(focal.json.data.asset.focalX, 42);
  });

  it('4. Publishing activates live SSR Bengali wedding URL with dynamic OG tags and accessible media', async () => {
    const pub = await apiJson('/api/studio/wedding/publish', { method: 'POST', token: clientAToken });
    assert.equal(pub.status, 200);
    assert.equal(pub.json.data.status, 'PUBLISHED');

    const liveRes = await fetch(`${baseUrl}/${clientASlug}`);
    assert.equal(liveRes.status, 200);
    const html = await liveRes.text();
    assert.match(html, /og:title/);
    assert.match(html, /শুভজিৎ চট্টোপাধ্যায়/);
    assert.match(html, /অমৃতা বন্দ্যোপাধ্যায়/);
    assert.match(html, /পরিকল্পনা ও ডিজিটাল অভিজ্ঞতায় — StarVnt Entertainment/);
    assert.match(html, new RegExp(clientAAssetUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

    // Public media now accessible
    const pubMedia = await fetch(`${baseUrl}${clientAAssetUrl}`);
    assert.equal(pubMedia.status, 200);
  });

  it('5. Guest submits real RSVP + Blessing; CSV export neutralizes formulas; Blessing hidden until approved', async () => {
    const rsvp = await apiJson(`/api/public/weddings/${clientASlug}/rsvp`, {
      method: 'POST',
      body: {
        guestName: '=HYPERLINK("http://evil.test","Guest")',
        attendanceStatus: 'ATTENDING',
        attendeeCount: 3,
        selectedCeremonyIds: [ceremonyId],
        dietaryPreferences: 'Vegetarian',
        personalMessage: 'শুভকামনা রইল!',
      },
    });
    assert.equal(rsvp.status, 201);

    const bl = await apiJson(`/api/public/weddings/${clientASlug}/blessings`, {
      method: 'POST',
      body: {
        authorName: 'মামণি ও মেসোমশাই',
        relation: 'পরিবার',
        message: 'নতুন জীবনের অশেষ আশীর্বাদ রইল।',
      },
    });
    assert.equal(bl.status, 201);
    blessingId = bl.json.data.id;

    // Pending blessing must NOT appear on public page yet
    const beforeApproveHtml = await (await fetch(`${baseUrl}/${clientASlug}`)).text();
    assert.doesNotMatch(beforeApproveHtml, /নতুন জীবনের অশেষ আশীর্বাদ রইল/);

    // Approve blessing as Client A
    const approve = await apiJson(`/api/studio/blessings/${blessingId}`, {
      method: 'PATCH',
      token: clientAToken,
      body: { status: 'APPROVED' },
    });
    assert.equal(approve.status, 200);

    const afterApproveHtml = await (await fetch(`${baseUrl}/${clientASlug}`)).text();
    assert.match(afterApproveHtml, /নতুন জীবনের অশেষ আশীর্বাদ রইল/);

    // Verify CSV formula neutralization
    const csvRes = await fetch(`${baseUrl}/api/studio/rsvps/export.csv`, {
      headers: { Authorization: `Bearer ${clientAToken}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.match(csvText, /'=HYPERLINK/);
  });

  it('6. QR Code and RFC 5545 .ICS calendar export work accurately', async () => {
    const qr = await apiJson('/api/studio/wedding/qr', { token: clientAToken });
    assert.equal(qr.status, 200);
    assert.match(qr.json.data.pngDataUrl, /^data:image\/png;base64,/);
    assert.match(qr.json.data.svg, /<svg/);

    const icsRes = await fetch(`${baseUrl}/api/public/weddings/${clientASlug}/calendar.ics`);
    assert.equal(icsRes.status, 200);
    const ics = await icsRes.text();
    assert.match(ics, /BEGIN:VCALENDAR\r\n/);
    assert.match(ics, /BEGIN:VEVENT\r\n/);
    assert.match(ics, /DTSTART:20270214T133000Z\r\n/);
  });

  it('7. Password-protected wedding gates guests until unlocked via valid password', async () => {
    const lock = await apiJson('/api/studio/wedding', {
      method: 'PATCH',
      token: clientAToken,
      body: { visibility: 'PASSWORD_PROTECTED', accessPassword: 'FamilyPass2027' },
    });
    assert.equal(lock.status, 200);

    const gatedHtml = await (await fetch(`${baseUrl}/${clientASlug}`)).text();
    assert.match(gatedHtml, /ব্যক্তিগত আমন্ত্রণপত্র/);
    assert.match(gatedHtml, /পাসওয়ার্ড সুরক্ষিত/);

    const wrongUnlock = await apiJson(`/api/public/weddings/${clientASlug}/unlock`, {
      method: 'POST',
      body: { password: 'WrongPassword' },
    });
    assert.equal(wrongUnlock.status, 401);

    const goodUnlock = await apiJson(`/api/public/weddings/${clientASlug}/unlock`, {
      method: 'POST',
      body: { password: 'FamilyPass2027' },
    });
    assert.equal(goodUnlock.status, 200);
    const setCookie = goodUnlock.headers.get('set-cookie');
    assert.ok(setCookie, 'Expected HttpOnly unlock cookie');

    const unlockedRes = await fetch(`${baseUrl}/${clientASlug}`, {
      headers: { Cookie: setCookie.split(';')[0] },
    });
    const unlockedHtml = await unlockedRes.text();
    assert.match(unlockedHtml, /শুভজিৎ চট্টোপাধ্যায়/);
  });

  it('8. Multi-tenant isolation: Client B cannot access or assign Client A media or workspace', async () => {
    const regB = await apiJson('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Riya Sen',
        email: 'riya.client@example.org',
        password: 'AnotherStrongPass#99',
      },
    });
    assert.equal(regB.status, 201);
    clientBToken = regB.json.data.token;

    // Client B tries to attach Client A's couple photo asset to Client B's wedding
    const hijack = await apiJson('/api/studio/wedding', {
      method: 'PATCH',
      token: clientBToken,
      body: { couplePhotoId: clientAAssetId },
    });
    assert.equal(hijack.status, 403);

    // Client B uploads their own file so we can verify cleanup on account delete
    const fdB = new FormData();
    fdB.append('file', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'riya-photo.png');
    fdB.append('category', 'BRIDE');
    const upB = await fetch(`${baseUrl}/api/studio/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${clientBToken}`, 'X-Requested-With': 'XMLHttpRequest' },
      body: fdB,
    });
    assert.equal(upB.status, 201);
    const upBJson = await upB.json();
    clientBAssetStorageKey = upBJson.data.asset.storageKey;

    // Regular client cannot access Super Admin routes
    const forbiddenAdmin = await apiJson('/api/admin/overview', { token: clientBToken });
    assert.equal(forbiddenAdmin.status, 403);
  });

  it('9. Super Admin claims first-run admin account, manages clients/workspaces, and locks re-claiming', async () => {
    const claim = await apiJson('/api/auth/admin-setup', {
      method: 'POST',
      body: {
        name: 'StarVnt Director',
        email: 'director@starvnt.internal',
        password: 'SuperAdminStrong#2027',
      },
    });
    assert.equal(claim.status, 201);
    superAdminToken = claim.json.data.token;

    // Second claim must fail with 409
    const secondClaim = await apiJson('/api/auth/admin-setup', {
      method: 'POST',
      body: { name: 'Intruder', email: 'intruder@example.com', password: 'Password1234!' },
    });
    assert.equal(secondClaim.status, 409);

    const ov = await apiJson('/api/admin/overview', { token: superAdminToken });
    assert.equal(ov.status, 200);
    assert.equal(ov.json.data.totalClients, 2);
    assert.equal(ov.json.data.publishedWeddings, 1);

    // Suspend & restore Client A
    const susp = await apiJson(`/api/admin/clients/${clientAUserId}/status`, {
      method: 'PATCH',
      token: superAdminToken,
      body: { isSuspended: true },
    });
    assert.equal(susp.status, 200);

    const blockedLogin = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: 'subhajit.client@example.org', password: 'StrongPassword#2027' },
    });
    assert.equal(blockedLogin.status, 403);

    await apiJson(`/api/admin/clients/${clientAUserId}/status`, {
      method: 'PATCH',
      token: superAdminToken,
      body: { isSuspended: false },
    });
  });

  it('10. Account deletion permanently erases Client B DB records and uploaded files on disk', async () => {
    const filePath = path.resolve(process.cwd(), 'uploads', clientBAssetStorageKey);
    assert.equal(fs.existsSync(filePath), true);

    const del = await apiJson('/api/auth/account', { method: 'DELETE', token: clientBToken });
    assert.equal(del.status, 200);
    assert.equal(fs.existsSync(filePath), false);

    const meAfter = await apiJson('/api/auth/me', { token: clientBToken });
    assert.equal(meAfter.status, 401);
  });
});
