/**
 * Consent-gated Meta Pixel (1694475908953355) loader & dispatcher.
 * - Loads fbevents.js asynchronously ONLY when marketing consent is granted
 *   AND metaPixelManagedByGtm === false (preventing duplicate Meta firing).
 * - Uses fbq('track', ...) for Meta standard events and fbq('trackCustom', ...)
 *   for custom events.
 * - Supports fbq('consent', 'grant' | 'revoke') and degrades gracefully if blocked.
 */

import { getAnalyticsConfig } from './config';

type FbqFunction = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  push?: (...args: unknown[]) => void;
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: FbqFunction;
    _fbq?: FbqFunction;
    __STARVNT_META_PIXEL_INITIALIZED__?: boolean;
  }
}

const META_PIXEL_SCRIPT_ID = 'starvnt-meta-pixel-script';
let pixelInitialized = false;

function installFbqQueueStub(): FbqFunction | null {
  if (typeof window === 'undefined') return null;
  if (typeof window.fbq === 'function') {
    return window.fbq;
  }

  const fbqStub: FbqFunction = function (...args: unknown[]) {
    if (fbqStub.callMethod) {
      fbqStub.callMethod(...args);
    } else if (fbqStub.queue) {
      fbqStub.queue.push(args);
    }
  };

  fbqStub.push = fbqStub;
  fbqStub.loaded = true;
  fbqStub.version = '2.0';
  fbqStub.queue = [];

  window.fbq = fbqStub;
  if (!window._fbq) {
    window._fbq = fbqStub;
  }
  return fbqStub;
}

/**
 * Initializes Meta Pixel 1694475908953355 once marketing consent is granted.
 * Automatically skipped when metaPixelManagedByGtm is true so events never duplicate.
 */
export function loadMetaPixel(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const { metaPixelId, metaPixelManagedByGtm } = getAnalyticsConfig();

  if (metaPixelManagedByGtm || !metaPixelId) {
    return false;
  }

  if (pixelInitialized || window.__STARVNT_META_PIXEL_INITIALIZED__) {
    try {
      window.fbq?.('consent', 'grant');
    } catch {
      // Ignore
    }
    return true;
  }

  try {
    const fbq = installFbqQueueStub();
    if (!fbq) return false;

    const existingScript =
      document.getElementById(META_PIXEL_SCRIPT_ID) ||
      document.querySelector('script[src*="connect.facebook.net/en_US/fbevents.js"]');

    if (!existingScript) {
      const script = document.createElement('script');
      script.id = META_PIXEL_SCRIPT_ID;
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      script.onerror = () => {
        // Ad-blocker or offline — degrade silently
      };

      const head = document.head || document.getElementsByTagName('head')[0];
      if (head) {
        head.appendChild(script);
      }
    }

    fbq('consent', 'grant');
    fbq('init', metaPixelId);

    pixelInitialized = true;
    window.__STARVNT_META_PIXEL_INITIALIZED__ = true;
    return true;
  } catch {
    return false;
  }
}

export function revokeMetaPixelConsent(): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof window.fbq === 'function') {
      window.fbq('consent', 'revoke');
    }
  } catch {
    // Ignore
  }
}

export function isMetaPixelLoaded(): boolean {
  return (
    pixelInitialized || Boolean(typeof window !== 'undefined' && window.__STARVNT_META_PIXEL_INITIALIZED__)
  );
}

/**
 * Dispatches a single Meta Pixel event (standard or custom) with an optional eventID
 * for deduplication. Skips silently if GTM manages Meta Pixel or if fbq isn't initialized.
 */
export function dispatchMetaPixelEvent(
  dispatchType: 'track' | 'trackCustom',
  eventName: string,
  params: Record<string, unknown>,
  eventId?: string,
): boolean {
  if (typeof window === 'undefined') return false;
  const { metaPixelManagedByGtm } = getAnalyticsConfig();
  if (metaPixelManagedByGtm) return false;
  if (!isMetaPixelLoaded() || typeof window.fbq !== 'function') return false;

  try {
    const options = eventId ? { eventID: eventId } : undefined;
    if (options) {
      window.fbq(dispatchType, eventName, params, options);
    } else {
      window.fbq(dispatchType, eventName, params);
    }
    return true;
  } catch {
    return false;
  }
}

export function __resetMetaPixelForTests(): void {
  pixelInitialized = false;
  if (typeof window !== 'undefined') {
    window.__STARVNT_META_PIXEL_INITIALIZED__ = false;
    delete window.fbq;
    delete window._fbq;
  }
  if (typeof document !== 'undefined') {
    const el = document.getElementById(META_PIXEL_SCRIPT_ID);
    el?.parentNode?.removeChild(el);
  }
}
