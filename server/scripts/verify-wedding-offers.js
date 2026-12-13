// Real Customer login and staff UI against an ephemeral database. No production credentials or data.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import net from 'node:net';
import http from 'node:http';
const root = fileURLToPath(new URL('../../', import.meta.url));
const output = resolve(root, 'tmp/qa/wedding-offers'); mkdirSync(output, { recursive: true });
const customerSite = process.env.STARVNT_CUSTOMER_QA_SITE;
if (!customerSite) throw new Error('Build Customer with VITE_API_URL=http://127.0.0.1:4070 and set STARVNT_CUSTOMER_QA_SITE to its output.');
Object.assign(process.env, { NODE_ENV: 'test', STARVNT_ENV_FILE: resolve(output, 'no-provider.env'), CLIENT_ORIGINS: 'http://127.0.0.1:5270,http://127.0.0.1:5271', COOKIE_SECURE: 'false', COOKIE_DOMAIN: '', JWT_EXTERNAL_SECRET: randomUUID(), JWT_ADMIN_SECRET: randomUUID(), EMAIL_SERVER_HOST: '127.0.0.1', EMAIL_SERVER_PORT: '2527', EMAIL_SERVER_USER: 'qa', EMAIL_SERVER_PASSWORD: 'qa', EMAIL_FROM: 'qa@example.test', RESEND_API_KEY: '' });
const { MongoMemoryServer } = await import('mongodb-memory-server');
const { chromium } = await import(process.env.STARVNT_PLAYWRIGHT_MODULE || '../../tmp/vendor-os-tools/node_modules/playwright/index.mjs');
const express = (await import('express')).default;
const { externalConn, adminConn } = await import('../src/db/index.js');
const { createApp } = await import('../src/app.js');
const { ExternalUser } = await import('../src/external/models/ExternalUser.js');
const { AdminUser } = await import('../src/admin/models/AdminUser.js');
const { OtpVerification } = await import('../src/external/models/OtpVerification.js');
const { hashPassword } = await import('../src/external/utils/password.js');
const { WeddingOfferRegistration } = await import('../src/offers/models.js');
const servers = []; let mongo, browser;
const report = { environment: 'Ephemeral MongoDB, isolated local SMTP, real API and production Customer + Partner builds', checks: [] };
const check = (name, value, expected) => { assert.deepEqual(value, expected, name); report.checks.push(name); console.log(`PASS: ${name}`); };
const listen = async (server, port) => { servers.push(server); await new Promise((done, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', done); }); };
try {
  // Minimal SMTP sink; accepts only synthetic local messages, never forwards mail.
  const smtp = net.createServer(socket => {
    socket.write('220 QA SMTP\r\n'); let buffer = '', inData = false;
    socket.on('data', chunk => {
      buffer += chunk;
      if (inData) { if (buffer.includes('\r\n.\r\n')) { inData = false; buffer = ''; socket.write('250 Message accepted\r\n'); } return; }
      while (buffer.includes('\r\n')) {
        const end = buffer.indexOf('\r\n'), line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (/^EHLO|^HELO/i.test(line)) socket.write('250-localhost\r\n250 AUTH PLAIN LOGIN\r\n');
        else if (/^AUTH/i.test(line)) socket.write('235 Authenticated\r\n');
        else if (/^DATA/i.test(line)) { inData = true; socket.write('354 End with dot\r\n'); break; }
        else if (/^QUIT/i.test(line)) socket.end('221 Bye\r\n');
        else socket.write('250 OK\r\n');
      }
    });
  }); await listen(smtp, 2527);
  mongo = await MongoMemoryServer.create();
  await Promise.all([externalConn.openUri(mongo.getUri('offers_browser')), adminConn.openUri(mongo.getUri('offers_browser_admin'))]);
  const password = 'OffersQa123!';
  await ExternalUser.create({ fullName: 'QA Wedding Customer', email: 'offers-customer@example.test', passwordHash: await hashPassword(password), accountType: 'CUSTOMER' });
  await AdminUser.create({ fullName: 'QA Office Staff', email: 'offers-staff@example.test', passwordHash: await hashPassword(password), role: 'ADMIN', permissions: ['financeCoupons.read', 'financeCoupons.manage'] });
  await listen(http.createServer(createApp()), 4070);
  const serve = async (directory, port) => {
    const site = express();
    site.use('/api', (req, res) => {
      const proxy = http.request({ hostname: '127.0.0.1', port: 4070, path: req.originalUrl, method: req.method, headers: req.headers }, response => { res.writeHead(response.statusCode, response.headers); response.pipe(res); });
      proxy.on('error', () => res.status(502).end()); req.pipe(proxy);
    });
    site.use(express.static(directory)); site.get('*', (_req, res) => res.sendFile(resolve(directory, 'index.html')));
    await listen(http.createServer(site), port);
  };
  await serve(resolve(customerSite), 5270); await serve(resolve(root, 'web/dist'), 5271);
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:5270/offers/#registration');
  await page.getByRole('link', { name: 'Customer login / register', exact: true }).click();
  check('Offers CTA enters Customer login with a local Offers return path', new URL(page.url()).pathname, '/login');
  await page.getByPlaceholder('you@example.com').fill('offers-customer@example.test');
  await page.getByRole('button', { name: 'Send OTP to Email', exact: true }).click();
  await page.getByPlaceholder('------').waitFor();
  const challenge = await OtpVerification.findOne({ phone: 'offers-customer@example.test' });
  await page.getByPlaceholder('------').fill(challenge.otp);
  await page.getByRole('button', { name: 'Verify Email', exact: true }).click();
  await page.getByPlaceholder('Enter your password').fill(password);
  await page.getByRole('button', { name: 'Continue Sign In', exact: true }).click();
  await page.waitForURL(/\/offers\/?#registration$/);
  await page.locator('#coupon-form').waitFor({ state: 'visible' });
  check('Actual OTP + password login returns to Customer Offers, without invitation redirect', new URL(page.url()).pathname.replace(/\/$/, ''), '/offers');
  await page.locator('#coupon-accept').check();
  await page.getByRole('button', { name: 'Generate my Coupon ID', exact: true }).click();
  await page.locator('#coupon-receipt strong').waitFor();
  const coupon = await page.locator('#coupon-receipt strong').innerText();
  check('Generated Coupon ID persisted in MongoDB', !!await WeddingOfferRegistration.exists({ code: coupon, status: 'REGISTERED', reward: null }), true);
  await page.reload(); await page.locator('#coupon-receipt strong').waitFor();
  check('Refresh keeps the same Customer Coupon ID', await page.locator('#coupon-receipt strong').innerText(), coupon);
  const staffPage = await context.newPage(); staffPage.setDefaultTimeout(20000);
  await staffPage.goto('http://127.0.0.1:5271/admin/login');
  await staffPage.locator('input[type=email]').fill('offers-staff@example.test');
  await staffPage.locator('input[type=password]').fill(password);
  await staffPage.getByRole('button', { name: 'Sign In to Platform', exact: true }).click();
  await staffPage.waitForURL('**/admin/dashboard');
  await staffPage.goto('http://127.0.0.1:5271/admin/wedding-offers');
  await staffPage.getByRole('heading', { name: 'Wedding Lucky Coupons', exact: true }).waitFor();
  await staffPage.getByRole('button', { name: new RegExp(coupon) }).click();
  await staffPage.getByLabel('Customer physically visited the office').check();
  await staffPage.getByLabel('Customer identity and Coupon ID checked').check();
  await staffPage.getByLabel('Verification notes', { exact: false }).fill('Synthetic Customer physically present; identity and eligibility checked.');
  await staffPage.getByRole('button', { name: 'Record office verification', exact: true }).click();
  await staffPage.getByRole('heading', { name: '2. Record approved reward', exact: true }).waitFor();
  check('Office verification is a separate saved transition', (await WeddingOfferRegistration.findOne({ code: coupon })).status, 'VERIFIED');
  await page.getByRole('button', { name: 'Refresh my coupon', exact: true }).click();
  await page.getByText('Office verified · Awaiting an approved reward and separate office redemption.', { exact: true }).waitFor();
  await staffPage.getByLabel('Benefit', { exact: false }).selectOption('package');
  await staffPage.getByLabel('Approved discount %').fill('40');
  await staffPage.getByLabel('Exact eligible services / package and inclusions').fill('QA selected wedding photography package only.');
  await staffPage.getByLabel('Written exclusions', { exact: false }).fill('Selected services only. Travel and taxes excluded. Full written quotation required.');
  await staffPage.getByLabel('Approval reason').fill('Synthetic office eligibility review approved.');
  await staffPage.getByLabel('Reward valid until (local time)').fill('2027-01-15T18:00');
  await staffPage.getByLabel('Eligibility, service availability and written terms confirmed').check();
  await staffPage.getByRole('button', { name: 'Confirm office reward redemption', exact: true }).click();
  await staffPage.getByRole('status').filter({ hasText: 'Approved reward recorded' }).waitFor();
  await page.getByRole('button', { name: 'Refresh my coupon', exact: true }).click();
  await page.getByText('40% OFF the specified eligible services only.', { exact: true }).waitFor();
  check('Customer sees real office-approved reward after redemption', (await WeddingOfferRegistration.findOne({ code: coupon })).status, 'REDEEMED');
  await page.screenshot({ path: resolve(output, 'customer-coupon-desktop.png'), fullPage: true });
  await staffPage.screenshot({ path: resolve(output, 'office-redemption.png'), fullPage: true });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    check(`${width}px Customer page has no horizontal overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: resolve(output, `customer-coupon-${width}.png`), fullPage: true });
  }
  check('No Customer page runtime errors', errors, []);
  report.coupon = coupon; report.completedAt = new Date().toISOString();
  writeFileSync(resolve(output, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  for (const server of servers.reverse()) await new Promise(done => server.close(done));
  await Promise.all([externalConn.close(), adminConn.close()]); await mongo?.stop();
}
