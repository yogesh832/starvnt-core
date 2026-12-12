/**
 * Privacy-first consent state manager for StarVnt Entertainment.
 * Default state denies optional analytics & marketing tracking until explicit user consent.
 */

import { getAnalyticsConfig } from './config';

export type ConsentStatus = 'unset' | 'accepted' | 'rejected' | 'custom';

export interface ConsentState {
  version: 1;
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  status: ConsentStatus;
  updatedAt: string | null;
}

export type ConsentListener = (state: ConsentState) => void;

const DEFAULT_CONSENT: ConsentState = {
  version: 1,
  necessary: true,
  analytics: false,
  marketing: false,
  status: 'unset',
  updatedAt: null,
};

let cachedConsent: ConsentState | null = null;
const listeners = new Set<ConsentListener>();
const modalOpenListeners = new Set<() => void>();

function isValidConsentRecord(raw: unknown): raw is ConsentState {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return (
    r.version === 1 &&
    r.necessary === true &&
    typeof r.analytics === 'boolean' &&
    typeof r.marketing === 'boolean' &&
    (r.status === 'unset' || r.status === 'accepted' || r.status === 'rejected' || r.status === 'custom')
  );
}

function readStoredConsent(): ConsentState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_CONSENT };
  }
  try {
    const key = getAnalyticsConfig().consentStorageKey;
    const raw = window.localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_CONSENT };
    const parsed: unknown = JSON.parse(raw);
    if (isValidConsentRecord(parsed)) {
      return { ...parsed };
    }
  } catch {
    // Storage may be unavailable in private/sandboxed browsing modes
  }
  return { ...DEFAULT_CONSENT };
}

function writeStoredConsent(state: ConsentState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const key = getAnalyticsConfig().consentStorageKey;
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private mode errors gracefully
  }
}

function notifyConsentListeners(next: ConsentState): void {
  for (const listener of listeners) {
    try {
      listener(next);
    } catch {
      // Never allow listener errors to break consent updates
    }
  }
}

export function getConsentState(): ConsentState {
  if (!cachedConsent) {
    cachedConsent = readStoredConsent();
  }
  return { ...cachedConsent };
}

export function hasAnalyticsConsent(): boolean {
  return getConsentState().analytics;
}

export function hasMarketingConsent(): boolean {
  return getConsentState().marketing;
}

export function hasConsentDecision(): boolean {
  return getConsentState().status !== 'unset';
}

export function saveConsentPreferences(prefs: {
  analytics: boolean;
  marketing: boolean;
  status?: ConsentStatus;
}): ConsentState {
  const derivedStatus: ConsentStatus =
    prefs.status ??
    (prefs.analytics && prefs.marketing
      ? 'accepted'
      : !prefs.analytics && !prefs.marketing
        ? 'rejected'
        : 'custom');

  const next: ConsentState = {
    version: 1,
    necessary: true,
    analytics: Boolean(prefs.analytics),
    marketing: Boolean(prefs.marketing),
    status: derivedStatus,
    updatedAt: new Date().toISOString(),
  };

  cachedConsent = next;
  writeStoredConsent(next);
  notifyConsentListeners(next);
  return { ...next };
}

export function acceptAllConsent(): ConsentState {
  return saveConsentPreferences({ analytics: true, marketing: true, status: 'accepted' });
}

export function rejectOptionalConsent(): ConsentState {
  return saveConsentPreferences({ analytics: false, marketing: false, status: 'rejected' });
}

export function withdrawConsent(): ConsentState {
  return saveConsentPreferences({ analytics: false, marketing: false, status: 'rejected' });
}

export function subscribeConsent(listener: ConsentListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Allows footer/profile privacy links anywhere in the app to open the
 * Consent Preferences modal cleanly without prop-drilling.
 */
export function openConsentPreferencesModal(): void {
  for (const fn of modalOpenListeners) {
    try {
      fn();
    } catch {
      // Ignore UI callback failures
    }
  }
}

export function subscribeConsentModalOpen(listener: () => void): () => void {
  modalOpenListeners.add(listener);
  return () => {
    modalOpenListeners.delete(listener);
  };
}

export function __resetConsentForTests(): void {
  cachedConsent = null;
  listeners.clear();
  modalOpenListeners.clear();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(getAnalyticsConfig().consentStorageKey);
    } catch {
      // Ignore
    }
  }
}
