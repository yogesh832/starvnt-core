// In-process invalidation hints only: message bodies and identities never enter
// the stream. Each subscriber must still read through customer-owned APIs.
const subscribers = new Map();
export function publishCustomerUpdate(customerId) {
  if (!customerId) return;
  for (const listener of subscribers.get(String(customerId)) || []) {
    try { listener(); } catch { /* A disconnected client cannot fail a write. */ }
  }
}
export function subscribeCustomerUpdates(customerId, listener) {
  const key = String(customerId);
  const listeners = subscribers.get(key) || new Set();
  if (listeners.size >= 8) return null;
  listeners.add(listener); subscribers.set(key, listeners);
  return () => { listeners.delete(listener); if (!listeners.size) subscribers.delete(key); };
}
