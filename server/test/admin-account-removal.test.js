import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { adminConn, externalConn } from '../src/db/index.js';
import { AdminAuditLog } from '../src/admin/models/AdminAuditLog.js';
import { AdminSession } from '../src/admin/models/AdminSession.js';
import { AdminUser } from '../src/admin/models/AdminUser.js';
import { signAdminAccessToken } from '../src/admin/utils/tokens.js';
import { ExternalUser } from '../src/external/models/ExternalUser.js';
import { VendorOrganization } from '../src/external/models/VendorOrganization.js';

let mongo, app;
before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await Promise.all([
    adminConn.openUri(mongo.getUri('admin_account_removal')),
    externalConn.openUri(mongo.getUri('external_account_removal')),
  ]);
  await Promise.all([AdminUser, AdminSession, AdminAuditLog].map(model => model.init()));
  app = createApp();
}, { timeout: 120_000 });
after(async () => {
  await Promise.all([adminConn.close(), externalConn.close()]);
  await mongo?.stop();
});

test('customer and vendor deactivation preserves linked records and rejects a vendor-only ID on the customer route', async () => {
  const owner = await fixture('SUPER_ADMIN');
  const [customer, vendor] = await Promise.all(['CUSTOMER', 'VENDOR'].map(accountType => ExternalUser.create({
    fullName: 'Test account', email: `${randomUUID()}@example.test`, accountType,
  })));
  const organization = await VendorOrganization.create({ businessName: 'Test vendor', owner: vendor.id });
  const deactivate = path => request(app).delete(`/api/admin/external-users/${path}`).set('Authorization', `Bearer ${owner.token}`);

  await deactivate(`customers/${vendor.id}`).expect(404);
  assert.equal((await ExternalUser.findById(vendor.id)).status, 'ACTIVE');
  await deactivate(`customers/${customer.id}`).expect(200);
  assert.equal((await ExternalUser.findById(customer.id)).status, 'DISABLED');
  await deactivate(`organizations/${organization.id}`).expect(200);
  assert.equal((await ExternalUser.findById(vendor.id)).status, 'SUSPENDED');
  assert.equal((await VendorOrganization.findById(organization.id)).isRestricted, true);
});

async function fixture(role) {
  const admin = await AdminUser.create({
    fullName: 'Disposable account', email: `${randomUUID()}@example.test`, passwordHash: 'fixture', role,
  });
  const session = await AdminSession.create({
    admin: admin.id, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 60_000),
  });
  return { admin, session, token: signAdminAccessToken(admin, session.id) };
}

test('only a Super Admin can remove an ordinary admin, with revoked sessions and a retained audit trail', async () => {
  const [owner, target, protectedOwner] = await Promise.all([fixture('SUPER_ADMIN'), fixture('ADMIN'), fixture('SUPER_ADMIN')]);
  const remove = (id, token) => request(app).delete(`/api/admin/users/${id}`).set('Authorization', `Bearer ${token}`);
  const directory = () => request(app).get('/api/admin/users').set('Authorization', `Bearer ${owner.token}`);

  await remove(target.admin.id, target.token).expect(403);
  await remove(owner.admin.id, owner.token).expect(400, { error: 'CANNOT_REMOVE_SELF' });
  await remove(protectedOwner.admin.id, owner.token).expect(400, { error: 'CANNOT_REMOVE_SUPER_ADMIN' });
  assert.ok((await directory().expect(200)).body.admins.some(admin => admin.id === target.admin.id));
  await request(app).post(`/api/admin/users/${target.admin.id}/disable`).set('Authorization', `Bearer ${owner.token}`).expect(200);
  await request(app).post(`/api/admin/users/${target.admin.id}/enable`).set('Authorization', `Bearer ${owner.token}`).expect(200);

  const active = await AdminSession.create({
    admin: target.admin.id, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 60_000),
  });
  const activeToken = signAdminAccessToken(target.admin, active.id);
  await request(app).get('/api/admin/auth/me').set('Authorization', `Bearer ${activeToken}`).expect(200);
  await Promise.all([remove(target.admin.id, owner.token).expect(200), remove(target.admin.id, owner.token).expect(200)]);

  assert.ok(!(await directory().expect(200)).body.admins.some(admin => admin.id === target.admin.id));
  assert.ok((await AdminUser.findById(target.admin.id)).removedAt);
  assert.ok((await AdminSession.findById(active.id)).revokedAt);
  await request(app).get('/api/admin/auth/me').set('Authorization', `Bearer ${activeToken}`).expect(401);
  await request(app).post(`/api/admin/users/${target.admin.id}/enable`).set('Authorization', `Bearer ${owner.token}`).expect(404);
  assert.equal(await AdminAuditLog.countDocuments({ action: 'ADMIN_REMOVE', targetId: target.admin.id, actor: owner.admin.id }), 1);
});
