import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeCustomerMessage, conversationContext, filterInboxThreads, inboxThreads, parseTextLinks, MAX_CHAT_LENGTH } from '../src/pages/customer/customerMessageState.js';

test('signed media links and link-only messages retain usable targets without confusing query parameters', () => {
  const image = 'https://cdn.example.test/photo.jpg?signature=abc&expires=999';
  const document = 'https://cdn.example.test/estimate.pdf?token=signed';
  const video = 'https://cdn.example.test/clip.mp4?signature=abc';
  const value = parseTextLinks(`Reference\nAttachment: ${image}\n${document}\n${video}`);
  assert.deepEqual(value.images, [image]); assert.deepEqual(value.pdfs, [document]); assert.deepEqual(value.videos, [video]); assert.equal(value.cleanText, 'Reference');
  const link = parseTextLinks('https://example.test/event-details'); assert.deepEqual(link.otherLinks, ['https://example.test/event-details']);
  assert.equal(parseTextLinks('https://evil.test/?next=drive.google.com').driveLinks.length, 0);
  assert.equal(parseTextLinks('https://user:secret@example.test/file.jpg').images.length, 0);
});
test('message IDs are never treated as conversation IDs and service context stays intact', () => {
  assert.equal(conversationContext({ id: 'message-id', eventId: 'event', bookingId: 'booking' }).threadId, null);
  assert.equal(conversationContext({ id: 'thread', lastMessageText: 'Hello' }).threadId, 'thread');
  assert.equal(conversationContext({ id: 'legacy', isEventConversation: true, lastMessageText: 'Hello', eventId: 'event', requirementId: 'service' }).key, 'event:event:service');
  assert.equal(conversationContext({ eventId: 'null' }).eventId, null);
  assert.equal(conversationContext({ threadId: 'exact', eventId: 'event' }).key, 'thread:exact');
});
test('legacy service and event-circle conversations remain visible without merging unrelated events', () => {
  const threads = [{ id: 't', eventId: 'a', bookingId: 'booking', lastMessageText: 'Saved' }];
  const messages = [{ id: 'm1', eventId: 'a', bookingId: 'booking', body: 'Already in t' }, { id: 'm2', eventId: 'a', requirementId: 'service', body: 'Service detail' }, { id: 'm3', eventId: 'b', requirementId: 'service', body: 'Other event' }, { id: 'm4', eventId: 'a', body: 'Circle', createdAt: '2026-11-20' }, { id: 'm5', eventId: 'a', body: 'Older circle', createdAt: '2026-11-19' }];
  const rows = inboxThreads(threads, messages);
  assert.equal(rows.length, 4);
  assert.equal(rows.filter(t => t.isEventConversation).length, 3);
  assert.ok(rows.some(t => t.lastMessageText === 'Circle'));
  assert.equal(new Set(rows.map(t => conversationContext(t).key)).size, 4);
});
test('search and unread filters use event/vendor context while leaving source order untouched', () => {
  const threads = [{ id: 'old', vendorName: 'Kumaon Studio', eventName: 'Wedding', lastMessageAt: '2026-11-01', unreadCount: 2 }, { id: 'new', vendorName: 'Event Caterer', eventName: 'Birthday', lastMessageAt: '2026-11-20', unreadCount: 0 }];
  assert.deepEqual(filterInboxThreads(threads).map(t => t.id), ['new', 'old']);
  assert.deepEqual(filterInboxThreads(threads, 'WEDDING', true).map(t => t.id), ['old']);
  assert.equal(filterInboxThreads(threads, 'birthday', true).length, 0); assert.equal(threads[0].id, 'old');
});
test('composer counts attachment URLs inside the same server message limit', () => {
  assert.equal(composeCustomerMessage('  hello  ', { url: 'https://example.test/photo.jpg' }), 'hello\nAttachment: https://example.test/photo.jpg');
  assert.equal(composeCustomerMessage('   ', null), '');
  assert.ok(composeCustomerMessage('a'.repeat(MAX_CHAT_LENGTH), { url: 'https://example.test/a.pdf' }).length > MAX_CHAT_LENGTH);
});
