import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('nearby customer, vendor and admin APIs are mounted behind authentication', async () => {
  const app = createApp();
  for (const path of ['/api/customer/nearby/policy', '/api/vendor/nearby/performance', '/api/admin/location-commerce/policy']) {
    const response = await request(app).get(path);
    assert.equal(response.status, 401, path);
    assert.notEqual(response.body.error, 'NOT_FOUND', path);
  }
});

test('vendor performance returns an owned empty report instead of a missing route', async () => {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const { externalConn, adminConn } = await import('../src/db/index.js');
  const { ExternalUser } = await import('../src/external/models/ExternalUser.js');
  const { VendorOrganization } = await import('../src/external/models/VendorOrganization.js');
  const { ExternalSession } = await import('../src/external/models/ExternalSession.js');
  const { signExternalAccessToken } = await import('../src/external/utils/tokens.js');
  const mongo = await MongoMemoryServer.create();
  try {
    await Promise.all([externalConn.openUri(mongo.getUri('nearby_vendor')), adminConn.openUri(mongo.getUri('nearby_admin'))]);
    const owner = await ExternalUser.create({ fullName: 'Nearby QA', email: 'nearby@example.test', accountType: 'VENDOR' });
    const vendor = await VendorOrganization.create({ owner: owner._id, businessName: 'Nearby QA', category: 'Photography' });
    owner.vendorOrganization = vendor._id; await owner.save();
    const session = await ExternalSession.create({ user: owner._id, refreshTokenHash: 'synthetic-nearby', expiresAt: new Date(Date.now() + 3600000) });
    const token = signExternalAccessToken(owner, session._id);
    const app = createApp();
    const response = await request(app).get('/api/vendor/nearby/performance?months=6').set('Authorization', `Bearer ${token}`).expect(200);
    assert.equal(response.body.report.enquiries, 0);
    assert.equal(response.body.report.confirmedBookings, 0);
    await request(app).get('/api/vendor/nearby/performance?months=99').set('Authorization', `Bearer ${token}`).expect(400);
  } finally {
    await Promise.all([externalConn.close(), adminConn.close()]); await mongo.stop();
  }
});
