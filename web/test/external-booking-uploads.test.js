import test from 'node:test';
import assert from 'node:assert/strict';
import { externalBookingUploadError as validate } from '../../shared/externalBookingUploads.js';

const file = (type = 'application/pdf', size = 1024) => ({ type, size });

test('private booking documents accept each supported format up to the exact size limit', () => {
  for (const type of ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']) {
    assert.equal(validate([file(type, 10 * 1024 * 1024)]), '');
    assert.match(validate([file(type, 10 * 1024 * 1024 + 1)]), /10 MB/);
  }
});

test('unsupported and unspecified types reject the whole selection', () => {
  for (const type of ['application/javascript', 'text/plain', 'image/svg+xml', '']) {
    assert.match(validate([file(), file(type)]), /PDF, JPEG, PNG or WebP/);
  }
});

test('document count includes existing attachments and queued selections', () => {
  assert.equal(validate([file()], { queuedCount: 2, existingCount: 17 }), '');
  assert.match(validate([file(), file()], { queuedCount: 2, existingCount: 17 }), /20 private documents/);
  assert.equal(validate([]), '');
  assert.equal(validate(Array.from({ length: 20 }, () => file())), '');
  assert.match(validate(Array.from({ length: 21 }, () => file())), /20 private documents/);
});
