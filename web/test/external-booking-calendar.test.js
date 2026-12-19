import { test } from 'node:test';
import assert from 'node:assert/strict';
import { externalBookingCalendar } from '../../shared/externalBookingCalendar.js';
import { externalBookingRequest, validateExternalWizardStep } from '../../shared/externalBookingWizard.js';
const record = () => ({ _id: 'booking-123', vendor: 'partner-123', recordType: 'EXTERNAL_COMMITMENT', status: 'ACTIVE', date: '2027-01-02', endDate: '2027-01-03', startTime: '22:00', endTime: '02:00', allDay: false, timezone: 'Asia/Kolkata', startAt: '2027-01-02T16:30:00Z', endAt: '2027-01-02T20:30:00Z', external: { customerName: 'Private Person', customerPhone: '+919876543210' }, externalBooking: { eventName: 'Wedding, evening; coverage', lifecycle: 'CONFIRMED', totalAmount: 0, allocations: [], buffers: {}, lineItems: [] } });
test('calendar export uses saved UTC timestamps, stable event identity and an actual private calendar alarm', () => {
  const content = externalBookingCalendar(record(), 60, new Date('2026-12-18T00:00:00Z'));
  assert.match(content, /DTSTART:20270102T163000Z\r\n/); assert.match(content, /DTEND:20270102T203000Z\r\n/);
  assert.match(content, /CLASS:PRIVATE/); assert.match(content, /TRIGGER:-PT60M/);
  assert.match(content, /SUMMARY:Wedding\\, evening\\; coverage/);
  assert.doesNotMatch(content, /Private Person|9876543210/);
  const second = externalBookingCalendar(record(), 0); assert.doesNotMatch(second, /VALARM/);
  assert.equal(content.match(/UID:[^\r]+/)[0], second.match(/UID:[^\r]+/)[0]);
});
test('untrusted event strings cannot inject ICS commands; Unicode folding preserves Bengali text', () => {
  const row = record(); row.externalBooking.eventName = 'বিয়ের অনুষ্ঠান '.repeat(20) + '\r\nATTENDEE:evil@example.test';
  const result = externalBookingCalendar(row);
  assert.doesNotMatch(result, /\r\nATTENDEE:/);
  assert.match(result.replace(/\r\n /g, ''), /\\nATTENDEE:evil@example.test/);
  assert.ok(result.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75));
});
test('closed records, unsaved events and invalid reminder options cannot generate a misleading reminder', () => {
  for (const state of ['CANCELLED', 'COMPLETED', 'LOST', 'REFUNDED']) assert.throws(() => externalBookingCalendar({ ...record(), externalBooking: { lifecycle: state } }), /closed/);
  assert.throws(() => externalBookingCalendar({ ...record(), startAt: null }), /timestamps/);
  assert.throws(() => externalBookingCalendar(record(), 10), /Choose/);
  assert.throws(() => externalBookingCalendar({ ...record(), recordType: 'CORE' }), /saved external/);
});
test('venue coordinates require a complete valid pair and survive normalized wizard submission', () => {
  const row = record(); row.serviceLocation = { coordinates: { lat: '', lng: '' } };
  assert.equal(validateExternalWizardStep(row, 1), ''); assert.equal(externalBookingRequest(row).serviceLocation.coordinates, undefined);
  row.serviceLocation.coordinates = { lat: '22.57', lng: '' }; assert.match(validateExternalWizardStep(row, 1), /both venue/);
  row.serviceLocation.coordinates = { lat: '91', lng: '88.36' }; assert.match(validateExternalWizardStep(row, 1), /valid ranges/);
  row.serviceLocation.coordinates = { lat: '22.57', lng: '88.36' }; assert.equal(validateExternalWizardStep(row, 1), '');
  assert.deepEqual(externalBookingRequest(row).serviceLocation.coordinates, { lat: 22.57, lng: 88.36 });
});
