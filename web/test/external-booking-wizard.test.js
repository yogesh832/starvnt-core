import { test } from 'node:test';
import assert from 'node:assert/strict';
import { externalBookingRequest, validateExternalWizardStep as validate } from '../../shared/externalBookingWizard.js';

const record = () => ({ date: '2027-01-10', endDate: '2027-01-10', allDay: false, startTime: '09:00', endTime: '18:00', timezone: 'Asia/Kolkata', scope: 'BUSINESS', external: {}, externalBooking: { totalAmount: 0, lineItems: [], allocations: [], buffers: {} } });
test('external wizard requires an explicit end date for overnight work and rejects impossible dates', () => {
  const form = record(); form.startTime = '22:00'; form.endTime = '02:00';
  assert.match(validate(form, 1), /next-day/);
  form.endDate = '2027-01-11'; assert.equal(validate(form, 1), '');
  form.date = '2027-02-30'; assert.match(validate(form, 1), /valid/);
});
test('unnecessary contact data is optional but a supplied phone must be valid', () => {
  const form = record(); assert.equal(validate(form, 0), '');
  form.external.customerPhone = '+91 98765 43210'; assert.equal(validate(form, 0), '');
  form.external.customerPhone = '123'; assert.match(validate(form, 0), /country code/);
});
test('external contract precision and resource quantities cannot imply invalid financial or capacity truth', () => {
  const form = record(); form.externalBooking.totalAmount = '19.995'; assert.match(validate(form, 3), /decimal/);
  form.externalBooking.totalAmount = '19.99'; assert.equal(validate(form, 3), '');
  form.scope = 'RESOURCE'; assert.match(validate(form, 2), /Assign/);
  form.scope = 'BUSINESS'; form.externalBooking.buffers.setupMinutes = 1.5; assert.match(validate(form, 2), /whole minutes/);
});

test('tentative holds reject invalid or expired expiry values', () => {
  const form = record(); form.externalBooking.lifecycle = 'ON_HOLD';
  for (const expiry of ['', 'not-a-date', '2020-01-01T00:00:00Z']) {
    form.externalBooking.holdExpiresAt = expiry; assert.match(validate(form, 5), /future expiry/);
  }
  form.externalBooking.holdExpiresAt = new Date(Date.now() + 3600000).toISOString();
  assert.equal(validate(form, 5), '');
});


test('new customer and venue details validate without requiring extra personal data', () => {
  const form = record();
  form.external = { customerEmail: 'bad-email' };
  assert.match(validate(form, 0), /email/);
  form.external = { venueMapUrl: 'javascript:alert(1)' };
  assert.match(validate(form, 1), /HTTPS/);
  form.external = { communicationPreferences: ['SMS'] };
  assert.match(validate(form, 0), /communication/);
  form.external = { customerEmail: 'client@example.test', venueMapUrl: 'https://maps.google.com/?q=venue', communicationPreferences: ['WHATSAPP'] };
  assert.equal(validate(form, 0), '');
  assert.equal(validate(form, 1), '');
});

test('request preserves edit revision and private details without accepting receipt or source authority', () => {
  const form = record();
  form._id = 'saved-booking'; form.revision = 4;
  form.external.customerEmail = ' client@example.test ';
  form.externalBooking.totalAmount = '75000';
  form.externalBooking.agreedAdvance = '25000';
  form.externalBooking.receipts = [{ amount: 25000 }];
  const request = externalBookingRequest(form);
  assert.equal(request.revision, 4);
  assert.equal(request.external.customerEmail, 'client@example.test');
  assert.equal(request.externalBooking.agreedAdvance, 25000);
  assert.equal(request.externalBooking.receipts, undefined);
  assert.equal(request.vendor, undefined);
});

test('saving an enquiry clears an incomplete tentative hold and never reports a payment', () => {
  const form = record();
  form.externalBooking.lifecycle = 'ON_HOLD';
  const request = externalBookingRequest(form, { draft: true });
  assert.equal(request.externalBooking.lifecycle, 'ENQUIRY');
  assert.equal(request.externalBooking.holdExpiresAt, null);
  assert.equal(request.externalBooking.receipts, undefined);
  form.externalBooking.agreedAdvance = 1;
  assert.match(validate(form, 3), /Agreed advance/);
});


test('Back navigation does not trap the Customer step behind an invalid Event map URL', () => {
  const form = record(); form.external.venueMapUrl = 'http://maps.google.com';
  assert.equal(validate(form, 0), '');
  assert.match(validate(form, 1), /HTTPS/);
  assert.equal(validate(form, 4), '');
  form.external.venueMapUrl = 'https://maps.google.com'; form.external.customerEmail = 'invalid';
  assert.match(validate(form, 0), /email/);
  assert.equal(validate(form, 1), '');
  form.external.notes = 'x'.repeat(1001);
  assert.match(validate(form, 4), /notes/);
});
