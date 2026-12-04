import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { config } from '../src/config.js';
import { createApp } from '../src/app.js';
import { adminConn, externalConn } from '../src/db/index.js';
import { AdminUser } from '../src/admin/models/AdminUser.js';
import { AdminSession } from '../src/admin/models/AdminSession.js';
import { hashPassword } from '../src/external/utils/password.js';

let mongo, app, root;
const password = 'SyntheticAdmin42!';
const originalPolicy = config.adminMfaRequiredForSuperAdmin;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await Promise.all([
    adminConn.openUri(mongo.getUri('login_admin')),
    externalConn.openUri(mongo.getUri('login_external')),
  ]);
  await Promise.all(Object.values(adminConn.models).map(model => model.init()));
  root = await AdminUser.create({
    email: 'root@login.example.test', fullName: 'Synthetic root', role: 'SUPER_ADMIN',
    passwordHash: await hashPassword(password), status: 'ACTIVE',
  });
  app = createApp();
}, { timeout: 120_000 });
after(async () => {
  config.adminMfaRequiredForSuperAdmin = originalPolicy;
  await Promise.all([adminConn.close(), externalConn.close()]);
  await mongo?.stop();
});

test('production defaults to password login, with an explicit MFA opt-in', () => {
  for (const [setting, expected] of [[undefined, false], ['false', false], ['true', true]]) {
    const env = { ...process.env, NODE_ENV: 'production', STARVNT_ENV_FILE: '__no_private_env_for_policy_test__' };
    delete env.ADMIN_MFA_REQUIRED_FOR_SUPER_ADMIN;
    if (setting !== undefined) env.ADMIN_MFA_REQUIRED_FOR_SUPER_ADMIN = setting;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e',
      "import {config} from './src/config.js'; console.log(JSON.stringify(config.adminMfaRequiredForSuperAdmin));"], {
      cwd: fileURLToPath(new URL('..', import.meta.url)), env, encoding: 'utf8', windowsHide: true,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout.trim()), expected);
  }
});

test('root password login creates a usable session; wrong passwords and disabled accounts remain rejected', async () => {
  config.adminMfaRequiredForSuperAdmin = false;
  const login = () => request(app).post('/api/admin/auth/login').send({ email: root.email, password });
  await request(app).post('/api/admin/auth/login').send({ email: root.email, password: 'wrong' }).expect(401);
  assert.equal(await AdminSession.countDocuments(), 0);
  const response = await login().expect(200);
  assert.ok(response.body.accessToken);
  assert.ok(response.headers['set-cookie']);
  assert.equal(response.body.admin.role, 'SUPER_ADMIN');
  assert.equal(response.body.admin.passwordHash, undefined);
  await request(app).get('/api/admin/auth/me').set('Authorization', `Bearer ${response.body.accessToken}`).expect(200);
  await AdminUser.updateOne({ _id: root.id }, { $set: { status: 'DISABLED' } });
  await login().expect(401, { error: 'ACCOUNT_DISABLED' });
  assert.equal(await AdminSession.countDocuments(), 1);
  await AdminUser.updateOne({ _id: root.id }, { $set: { status: 'ACTIVE' } });
});

test('explicit MFA requirements remain enforced without creating sessions', async () => {
  const count = await AdminSession.countDocuments();
  const login = () => request(app).post('/api/admin/auth/login').send({ email: root.email, password });
  config.adminMfaRequiredForSuperAdmin = true;
  assert.equal((await login().expect(403)).body.error, 'MFA_SETUP_REQUIRED');
  config.adminMfaRequiredForSuperAdmin = false;
  await AdminUser.updateOne({ _id: root.id }, { $set: { mfaRequired: true } });
  assert.equal((await login().expect(403)).body.error, 'MFA_SETUP_REQUIRED');
  assert.equal(await AdminSession.countDocuments(), count);
});
