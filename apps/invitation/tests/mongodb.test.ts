import test from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/server/db.ts';
import { invitationIndexManifest } from '../src/server/mongoIndexes.ts';
import { invitationPath, rewriteInvitationHtml } from '../src/server/basePath.ts';
import { createApp } from '../src/server/app.ts';

test.after(async () => { await prisma.$disconnect(); });

test('all models remain inside the invitation collection namespace', () => {
  const manifest = invitationIndexManifest();
  assert.ok(manifest.length > 20);
  assert.ok(manifest.every(m => m.collection.startsWith('invitation_')));
  const google = manifest.find(m => m.collection === 'invitation_user')!.indexes.find(i => 'googleId' in i.key)!;
  assert.equal(google.unique, true);
  assert.deepEqual(google.partialFilterExpression, { googleId: { $type: 'string' } });
});

test('multiple customers without optional Google IDs can register, duplicate email cannot', async () => {
  const suffix = Date.now();
  const a = await prisma.user.create({ data: { name: 'Atlas QA A', email: `atlas-a-${suffix}@example.invalid`, googleId: null } });
  const b = await prisma.user.create({ data: { name: 'Atlas QA B', email: `atlas-b-${suffix}@example.invalid`, googleId: null } });
  assert.notEqual(a.id, b.id);
  await assert.rejects(prisma.user.create({ data: { name: 'Duplicate', email: a.email } }));
});

test('MongoDB transaction rollback does not retain partially written invitation users', async () => {
  const email = `rollback-${Date.now()}@example.invalid`;
  await assert.rejects(prisma.$transaction(async tx => {
    await tx.user.create({ data: { name: 'Rollback QA', email } });
    throw new Error('rollback-test');
  }));
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test('mounted SSR links, API calls and media stay within /invite without double-prefixing', () => {
  process.env.BASE_PATH = '/invite';
  try {
    assert.equal(invitationPath('/api/media/photo'), '/invite/api/media/photo');
    assert.equal(invitationPath('/invite/templates'), '/invite/templates');
    assert.equal(invitationPath('https://starvnt.com/'), 'https://starvnt.com/');
    const html = rewriteInvitationHtml('<!doctype html><a href="/templates">Templates</a><img src="/src/assets/photo.jpg"><script>fetch("/api/v1/templates")</script>');
    assert.match(html, /href="\/invite\/templates"/);
    assert.match(html, /src="\/invite\/src\/assets\/photo.jpg"/);
    assert.match(html, /fetch\("\/invite\/api\/v1\/templates"\)/);
  } finally { delete process.env.BASE_PATH; }
});

test('concurrent RSVPs in different languages cannot overbook the last place', async () => {
  const suffix = Date.now();
  const owner = await prisma.user.create({ data: { name: 'Capacity QA', email: `capacity-${suffix}@example.invalid` } });
  const event = await prisma.event.create({ data: { ownerId: owner.id, slug: `capacity-${suffix}`, titleEn: 'Capacity test', status: 'PUBLISHED', rsvpCapacity: 1 } });
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  try {
    const responses = await Promise.all(['en', 'bn'].map(locale => fetch(`http://127.0.0.1:${address.port}/api/v1/public/events/${event.slug}/rsvp`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guestName: `Guest ${locale}`, attendanceStatus: 'ATTENDING', attendeeCount: 1, submittedLocale: locale }),
    })));
    assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
    assert.equal(await prisma.eventRegistration.count({ where: { eventId: event.id, attendanceStatus: 'ATTENDING' } }), 1);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});

test('production disables public super-admin claiming and Phase 2 ticket routes', async () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  try {
    const base = `http://127.0.0.1:${address.port}`;
    const setup = await fetch(`${base}/api/auth/admin-setup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(setup.status, 403);
    const partner = await fetch(`${base}/api/auth/register-vendor`, { method: 'POST' });
    assert.equal(partner.status, 410);
    assert.equal((await partner.json()).data.portalUrl, 'https://partner.starvnt.com/');
    const ticket = await fetch(`${base}/api/v1/events/example/tickets`, { method: 'POST' });
    assert.equal(ticket.status, 404);
    assert.equal((await ticket.json()).error.code, 'FEATURE_DEFERRED');
  } finally {
    process.env.NODE_ENV = previous;
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
