import { subscribeCustomerUpdates } from '../../common/customerLiveUpdates.js';
import { VendorMessageThread } from '../../external/models/VendorMessageThread.js';
import { ExternalSession } from '../../external/models/ExternalSession.js';
import { ExternalUser } from '../../external/models/ExternalUser.js';
import { CustomerNotification } from '../models/index.js';

export function customerLiveUpdates(req, res) {
  const customerId = req.externalUser._id;
  let closed = false, busy = false, fingerprint, nextSessionCheck = 0;
  const send = type => { if (!closed && !res.writableEnded) res.write(`data: ${JSON.stringify({ type })}\n\n`); };
  const unsubscribe = subscribeCustomerUpdates(customerId, () => send('refresh'));
  if (!unsubscribe) return res.status(429).json({ error: 'LIVE_CONNECTION_LIMIT', message: 'Too many live customer sessions. Close an unused tab.' });
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-store, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders(); send('connected');
  // The database check catches writes from another server instance or a path
  // that does not create a notification. Immediate local writes use the bus.
  const poll = async () => {
    if (closed || busy) return; busy = true;
    try {
      if (Date.now() >= nextSessionCheck) {
        const [session, user] = await Promise.all([
          ExternalSession.exists({ _id: req.externalSession._id, user: customerId, revokedAt: null, expiresAt: { $gt: new Date() } }),
          ExternalUser.exists({ _id: customerId, status: 'ACTIVE', accountType: 'CUSTOMER' }),
        ]);
        if (!session || !user) { cleanup(); res.end(); return; }
        nextSessionCheck = Date.now() + 15000;
      }
      const [threads, notification] = await Promise.all([
        VendorMessageThread.find({ customer: customerId }).select('_id updatedAt lastMessageAt unreadClientCount status').sort({ lastMessageAt: -1, updatedAt: -1 }).limit(30).lean(),
        CustomerNotification.findOne({ customer: customerId }).select('_id createdAt readAt').sort({ createdAt: -1 }).lean(),
      ]);
      const current = JSON.stringify({ threads, notification });
      if (fingerprint !== undefined && current !== fingerprint) send('refresh');
      fingerprint = current;
    } catch { send('sync-required'); }
    finally { busy = false; }
  };
  const timer = setInterval(poll, 3000);
  const heartbeat = setInterval(() => { if (!closed) res.write(': heartbeat\n\n'); }, 15000);
  // Reconnect through authentication regularly instead of keeping an old
  // authorization decision alive indefinitely.
  const lifetime = setTimeout(() => { cleanup(); res.end(); }, 120000);
  function cleanup() { if (closed) return; closed = true; clearInterval(timer); clearInterval(heartbeat); clearTimeout(lifetime); unsubscribe(); }
  res.on('close', cleanup); req.on('aborted', cleanup);
  void poll();
}
