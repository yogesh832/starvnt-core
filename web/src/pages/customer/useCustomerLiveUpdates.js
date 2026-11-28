import { useEffect, useState } from 'react';
import { externalApi } from '../../lib/api.js';
export const CUSTOMER_INBOX_EVENT = 'starvnt:customer-inbox-refresh';
export function useCustomerLiveUpdates() {
  const [status, setStatus] = useState('connecting');
  useEffect(() => {
    let stopped = false, controller, reconnect, debounce, fallback, connected = false, failures = 0;
    const announce = () => { clearTimeout(debounce); debounce = setTimeout(() => { if (!stopped) window.dispatchEvent(new Event(CUSTOMER_INBOX_EVENT)); }, 120); };
    const connect = async () => {
      clearTimeout(reconnect); controller?.abort();
      if (stopped) return;
      if (document.visibilityState === 'hidden') { connected = false; setStatus('paused'); return; }
      if (!navigator.onLine) { connected = false; setStatus('offline'); return; }
      controller = new AbortController(); const current = controller;
      setStatus(failures ? 'reconnecting' : 'connecting');
      try {
        await externalApi.stream('/customer/messages/live', { method: 'GET', signal: current.signal }, event => {
          if (stopped || current.signal.aborted) return;
          if (event.type === 'connected') { failures = 0; connected = true; setStatus('live'); announce(); }
          if (['refresh', 'sync-required'].includes(event.type)) announce();
        });
      } catch { /* Fallback refresh stays available while reconnecting. */ }
      if (stopped || current.signal.aborted) return;
      connected = false; failures += 1; setStatus('reconnecting');
      reconnect = setTimeout(connect, Math.min(15000, 1000 * 2 ** Math.min(failures - 1, 4)));
    };
    const resume = () => { controller?.abort(); clearTimeout(reconnect); connected = false; if (document.visibilityState === 'hidden') setStatus('paused'); else { announce(); void connect(); } };
    const offline = () => { controller?.abort(); connected = false; setStatus('offline'); };
    document.addEventListener('visibilitychange', resume); window.addEventListener('online', resume); window.addEventListener('offline', offline);
    fallback = setInterval(() => { if (!connected && navigator.onLine && document.visibilityState !== 'hidden') announce(); }, 10000);
    void connect();
    return () => { stopped = true; controller?.abort(); clearTimeout(reconnect); clearTimeout(debounce); clearInterval(fallback); document.removeEventListener('visibilitychange', resume); window.removeEventListener('online', resume); window.removeEventListener('offline', offline); };
  }, []);
  return status;
}
