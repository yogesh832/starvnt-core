export const MAX_CHAT_LENGTH = 2000;
export const MAX_CHAT_FILE_BYTES = 25 * 1024 * 1024;
export function conversationContext(thread = {}) {
  const threadId = thread.threadId || (!thread.isEventConversation && Object.hasOwn(thread, 'lastMessageText') ? thread.id : null);
  const eventId = !['null', 'undefined', ''].includes(String(thread.eventId || '')) ? thread.eventId : null;
  const bookingId = thread.bookingId || null, requirementId = thread.requirementId || thread.serviceId || null;
  return { threadId, eventId, bookingId, requirementId, key: threadId ? `thread:${threadId}` : `event:${eventId}:${bookingId || requirementId || 'general'}` };
}
export function composeCustomerMessage(text, attachment) {
  return [String(text || '').trim(), attachment?.url ? `Attachment: ${attachment.url}` : ''].filter(Boolean).join('\n');
}
export function fileLabel(url) {
  try { return decodeURIComponent(new URL(url).pathname.split('/').pop()) || 'Attachment'; } catch { return 'Attachment'; }
}
export function parseTextLinks(text) {
  if (typeof text !== 'string') text = '';
  const result = { cleanText: '', images: [], videos: [], pdfs: [], driveLinks: [], otherLinks: [] };
  const urls = [...new Set((text.match(/https?:\/\/[^\s<>]+/gi) || []).map(value => value.replace(/[.,;:!?)]+$/, '')))];
  let clean = text;
  for (const value of urls) {
    let url; try { url = new URL(value); } catch { continue; }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
    const host = url.hostname.toLowerCase(), path = url.pathname.toLowerCase();
    const cloud = ['drive.google.com', 'docs.google.com', 'dropbox.com', 'www.dropbox.com', 'onedrive.live.com'].includes(host);
    if (cloud) result.driveLinks.push(value);
    else if (/\.(mp4|webm|mov|mkv|avi)$/.test(path) || path.includes('/video/upload/')) result.videos.push(value);
    else if (/\.(png|jpe?g|gif|webp|avif|svg)$/.test(path) || path.includes('/image/upload/')) result.images.push(value);
    else if (/\.(pdf|docx?|xlsx?|pptx?|zip|rar|txt)$/.test(path) || path.includes('/raw/upload/')) result.pdfs.push(value);
    else result.otherLinks.push(value);
    clean = clean.split(value).join('');
  }
  result.cleanText = clean.replace(/(?:\[Attached Media\/Link\]:|📷\s*Attachment:|\[?Attachment\]?:|\[Media\]:|Chat attachment preview)/gi, '').replace(/\n\s*\n/g, '\n').trim();
  return result;
}
export function filterInboxThreads(threads, query = '', unreadOnly = false) {
  const needle = query.trim().toLocaleLowerCase();
  return threads.filter(t => (!unreadOnly || t.unreadCount > 0) && (!needle || [t.vendorName, t.vendorCategory, t.eventName, t.lastMessageText].filter(Boolean).join(' ').toLocaleLowerCase().includes(needle)))
    .slice().sort((a, b) => (+new Date(b.lastMessageAt) || 0) - (+new Date(a.lastMessageAt) || 0));
}
export function inboxThreads(threads = [], messages = []) {
  const rows = [...threads], legacy = new Map();
  for (const message of messages.slice().sort((a, b) => (+new Date(b.createdAt) || 0) - (+new Date(a.createdAt) || 0))) {
    if (!message.eventId) continue;
    if (threads.some(t => (message.threadId && t.id === message.threadId) || (t.eventId === message.eventId && ((message.bookingId && t.bookingId === message.bookingId) || (message.requirementId && (t.requirementId || t.serviceId) === message.requirementId))))) continue;
    const context = conversationContext(message);
    if (legacy.has(context.key)) continue;
    legacy.set(context.key, { ...message, id: context.key, isEventConversation: true, vendorName: message.bookingId || message.requirementId ? (message.senderType === 'vendor' ? message.senderName : 'Service conversation') : 'Event Circle', eventName: message.eventTitle || 'Event conversation', lastMessageText: message.body || '', lastMessageAt: message.createdAt, unreadCount: 0 });
  }
  return [...rows, ...legacy.values()];
}
