import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partnerPortalOrigin } from '../../shared/portalBranding.js';

test('Partner origin accepts safe staging and local URLs but drops credentials', () => {
  assert.equal(partnerPortalOrigin('https://partner-stage.example.test/path?secret=hidden'), 'https://partner-stage.example.test');
  assert.equal(partnerPortalOrigin('http://localhost:5173'), 'http://localhost:5173');
  assert.equal(partnerPortalOrigin('https://user:secret@partner-stage.example.test'), 'https://partner.starvnt.com');
});
test('login notice and branding use Partner while retaining the account role', () => {
  const login = readFileSync(new URL('../src/pages/external/Login.jsx', import.meta.url), 'utf8');
  assert.match(login, /'VENDOR' \? 'Partner'/);
  assert.doesNotMatch(login, /Go to Vendor|Welcome back to Vendor OS/);
  assert.match(login, /portalLoginUrl\(mismatch.accountType\)/);
});

test('customer login never promotes a background restore error to an account warning', () => {
  const login = readFileSync(new URL('../src/pages/external/Login.jsx', import.meta.url), 'utf8');
  const auth = readFileSync(new URL('../src/auth/ExternalAuthContext.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(login, /portalMismatch \|\| sessionError/);
  assert.doesNotMatch(auth, /setSessionError\(error\.data\)/);
  assert.match(login, /setPortalMismatch\(err\.data\?\.error === 'ACCOUNT_TYPE_MISMATCH'/);
});
