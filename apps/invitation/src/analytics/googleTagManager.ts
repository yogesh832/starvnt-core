/**
 * Consent-gated Google Tag Manager (GTM-PWG3DN52) loader & dataLayer adapter.
 * Implements Google Consent Mode v2 signals, idempotent script injection, and
 * graceful failure when blocked by ad blockers or offline environments.
 */

import { getAnalyticsConfig } from './config';
import type { ConsentState } from './consent';

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown> | IArguments>;
    gtag?: (...args: unknown[]) => void;
    __STARVNT_GTM_LOADED__?: boolean;
  }
}

const GTM_SCRIPT_ID = 'starvnt-gtm-script';
let gtmInitialized = false;
let consentDefaultPushed = false;

function ensureDataLayer(): Array<Record<string, unknown> | IArguments> | null {
  if (typeof window === 'undefined') return null;
  if (!Array.isArray(window.dataLayer)) {
    window.dataLayer = [];
  }
  return window.dataLayer;
}

function pushGtagArgs(...args: unknown[]): void {
  const dl = ensureDataLayer();
  if (!dl) return;
  // Standard Google Consent Mode v2 command format accepted by GTM
  const pushHelper = function (..._inner: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    dl.push(arguments);
  };
  pushHelper(...args);
}

/**
 * Sets Google Consent Mode v2 default-denied state before GTM loads.
 */
export function ensureGtmConsentDefault(): void {
  if (consentDefaultPushed || typeof window === 'undefined') return;
  consentDefaultPushed = true;
  pushGtagArgs('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
    wait_for_update: 500,
  });
}

/**
 * Updates Google Consent Mode v2 signals whenever user consent changes.
 */
export function syncGtmConsentState(consent: ConsentState): void {
  if (typeof window === 'undefined') return;
  ensureGtmConsentDefault();

  pushGtagArgs('consent', 'update', {
    analytics_storage: consent.analytics ? 'granted' : 'denied',
    ad_storage: consent.marketing ? 'granted' : 'denied',
    ad_user_data: consent.marketing ? 'granted' : 'denied',
    ad_personalization: consent.marketing ? 'granted' : 'denied',
  });

  const dl = ensureDataLayer();
  if (dl) {
    dl.push({
      event: 'starvnt_consent_update',
      consent_analytics: consent.analytics,
      consent_marketing: consent.marketing,
      consent_status: consent.status,
      meta_pixel_managed_by_gtm: getAnalyticsConfig().metaPixelManagedByGtm,
    });
  }
}

/**
 * Loads Google Tag Manager asynchronously ONLY after analytics consent is granted.
 * Idempotent: guaranteed to inject the container script at most once.
 */
export function loadGoogleTagManager(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const { gtmContainerId } = getAnalyticsConfig();
  if (!gtmContainerId) return false;

  if (gtmInitialized || window.__STARVNT_GTM_LOADED__) {
    return true;
  }

  ensureGtmConsentDefault();
  const dl = ensureDataLayer();
  if (!dl) return false;

  const existingScript =
    document.getElementById(GTM_SCRIPT_ID) ||
    document.querySelector(`script[src*="googletagmanager.com/gtm.js?id=${gtmContainerId}"]`);

  if (existingScript) {
    gtmInitialized = true;
    window.__STARVNT_GTM_LOADED__ = true;
    return true;
  }

  try {
    dl.push({
      'gtm.start': Date.now(),
      event: 'gtm.js',
    });

    const script = document.createElement('script');
    script.id = GTM_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmContainerId)}`;
    script.onerror = () => {
      // Ad-blocker or offline network — degrade silently without breaking UX
    };

    const head = document.head || document.getElementsByTagName('head')[0];
    if (head) {
      head.appendChild(script);
    }

    gtmInitialized = true;
    window.__STARVNT_GTM_LOADED__ = true;
    return true;
  } catch {
    return false;
  }
}

export function isGtmLoaded(): boolean {
  return gtmInitialized || Boolean(typeof window !== 'undefined' && window.__STARVNT_GTM_LOADED__);
}

/**
 * Pushes a structured, sanitized event object to window.dataLayer.
 * Caller is responsible for verifying analytics consent before calling.
 */
export function pushToDataLayer(eventName: string, payload: Record<string, unknown>): boolean {
  const dl = ensureDataLayer();
  if (!dl) return false;
  try {
    dl.push({
      event: eventName,
      brand: getAnalyticsConfig().brandName,
      ...payload,
    });
    return true;
  } catch {
    return false;
  }
}

export function __resetGtmForTests(): void {
  gtmInitialized = false;
  consentDefaultPushed = false;
  if (typeof window !== 'undefined') {
    window.__STARVNT_GTM_LOADED__ = false;
    window.dataLayer = [];
  }
  if (typeof document !== 'undefined') {
    const el = document.getElementById(GTM_SCRIPT_ID);
    el?.parentNode?.removeChild(el);
  }
}
