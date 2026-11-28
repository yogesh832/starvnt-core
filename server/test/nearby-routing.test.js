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
