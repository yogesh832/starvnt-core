/**
 * Unified Analytics & Conversion Tracking Facade for StarVnt Entertainment.
 *
 * Responsibilities:
 * - Coordinates consent-gated loading of Meta Pixel (1694475908953355) & GTM (GTM-PWG3DN52)
 * - Captures and persists UTM / fbclid / gclid attribution only when marketing consent permits
 * - Protects against React StrictMode duplicate PageViews and rapid duplicate event fires
 * - Strips PII and sensitive URL query parameters before any dispatch
 * - Separates free invitations strictly from paid Purchase events
 * - Exposes a clean development-only debug snapshot without cluttering production UI
 */

import { getAnalyticsConfig } from './config';
import {
  acceptAllConsent,
  getConsentState,
  hasAnalyticsConsent,
  hasMarketingConsent,
  openConsentPreferencesModal,
  rejectOptionalConsent,
  saveConsentPreferences,
  subscribeConsent,
  withdrawConsent,
  type ConsentState,
} from './consent';
import {
  EVENT_REGISTRY,
  extractAttributionFromSearch,
  sanitizePayload,
  sanitizeTrackedUrl,
  type StarVntEventKey,
  type StoredAttribution,
} from './events';
import {
  __resetGtmForTests,
  ensureGtmConsentDefault,
  isGtmLoaded,
  loadGoogleTagManager,
  pushToDataLayer,
  syncGtmConsentState,
} from './googleTagManager';
import {
  __resetMetaPixelForTests,
  dispatchMetaPixelEvent,
  isMetaPixelLoaded,
  loadMetaPixel,
  revokeMetaPixelConsent,
} from './metaPixel';

export interface DebugEventLogEntry {
  timestamp: string;
  eventKey: StarVntEventKey;
  gtmEvent: string;
  metaEvent: string;
  metaDispatchType: 'track' | 'trackCustom';
  eventId: string;
  sentToGtm: boolean;
  sentToMeta: boolean;
  skippedReason?: string;
  payload: Record<string, unknown>;
}

export interface AnalyticsDebugSnapshot {
  brand: string;
  metaPixelId: string;
  gtmContainerId: string;
  metaPixelManagedByGtm: boolean;
  consent: ConsentState;
  providers: {
    gtmLoaded: boolean;
    metaPixelLoaded: boolean;
  };
  attribution: StoredAttribution;
  recentEvents: DebugEventLogEntry[];
}

declare global {
  interface Window {
    __STARVNT_ANALYTICS_DEBUG__?: () => AnalyticsDebugSnapshot;
  }
}

let initialized = false;
let unsubscribeConsentHandler: (() => void) | null = null;
let lastTrackedPagePath: string | null = null;
let lastTrackedPageTs = 0;
let pendingInitialPageView: { path?: string; title?: string; routeName?: string } | null = null;
const recentEventFingerprints = new Map<string, number>();
const debugEventLog: DebugEventLogEntry[] = [];
const MAX_DEBUG_LOG = 50;

function generateEventId(eventKey: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `sv_${eventKey}_${Date.now()}_${rand}`;
}

function logDebug(message: string, details?: unknown): void {
  const cfg = getAnalyticsConfig();
  if (!cfg.debugEnabled) return;
  if (typeof console !== 'undefined' && typeof console.debug === 'function') {
    console.debug(`[STARVNT Analytics] ${message}`, details ?? '');
  }
}

function recordDebugEntry(entry: DebugEventLogEntry): void {
  debugEventLog.unshift(entry);
  if (debugEventLog.length > MAX_DEBUG_LOG) {
    debugEventLog.length = MAX_DEBUG_LOG;
  }
  logDebug(
    `${entry.eventKey} -> GTM:${entry.sentToGtm ? 'sent' : 'skipped'} | Meta:${entry.sentToMeta ? 'sent' : 'skipped'}`,
    entry,
  );
}

/**
 * Reads persisted UTM / fbclid / gclid attribution (returns empty object if marketing consent is denied).
 */
export function getStoredAttribution(): StoredAttribution {
  if (!hasMarketingConsent()) return {};
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(getAnalyticsConfig().attributionStorageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as StoredAttribution;
  } catch {
    return {};
  }
}

export function clearStoredAttribution(): void {
  if (typeof window === 'undefined') return;
  const key = getAnalyticsConfig().attributionStorageKey;
  try {
    window.localStorage?.removeItem(key);
  } catch {
    // Ignore
  }
  try {
    window.sessionStorage?.removeItem(key);
  } catch {
    // Ignore
  }
}

/**
 * Captures UTM & ad click IDs from the current URL and persists them ONLY when
 * marketing consent has been granted.
 */
export function captureAttributionFromLocation(searchOverride?: string, pathnameOverride?: string): StoredAttribution {
  if (!hasMarketingConsent()) {
    return {};
  }
  if (typeof window === 'undefined' && !searchOverride) return {};

  const search = searchOverride ?? window.location.search;
  const pathname = pathnameOverride ?? window.location.pathname;
  const incoming = extractAttributionFromSearch(search, pathname);

  const existing = getStoredAttribution();
  const merged: StoredAttribution = {
    ...existing,
    ...incoming,
  };

  if (Object.keys(incoming).length > 0 && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(getAnalyticsConfig().attributionStorageKey, JSON.stringify(merged));
    } catch {
      // Ignore storage quota errors
    }
  }

  return merged;
}

function applyConsentToProviders(consent: ConsentState): void {
  syncGtmConsentState(consent);

  if (consent.analytics) {
    loadGoogleTagManager();
  }

  if (consent.marketing) {
    captureAttributionFromLocation();
    loadMetaPixel();
  } else {
    revokeMetaPixelConsent();
    clearStoredAttribution();
  }

  // If the visitor landed before granting consent and then clicked Accept,
  // flush the current page's initial PageView cleanly once.
  if ((consent.analytics || consent.marketing) && pendingInitialPageView) {
    const pending = pendingInitialPageView;
    pendingInitialPageView = null;
    trackPageView(pending);
  }
}

/**
 * Initializes the centralized STARVNT analytics controller.
 * Safe to invoke repeatedly (idempotent across React StrictMode double-mounts).
 */
export function initializeAnalytics(): AnalyticsDebugSnapshot {
  if (!initialized) {
    initialized = true;
    ensureGtmConsentDefault();

    const currentConsent = getConsentState();
    applyConsentToProviders(currentConsent);

    unsubscribeConsentHandler = subscribeConsent((nextConsent) => {
      applyConsentToProviders(nextConsent);
    });

    if (typeof window !== 'undefined' && getAnalyticsConfig().debugEnabled) {
      window.__STARVNT_ANALYTICS_DEBUG__ = getAnalyticsDebugSnapshot;
    }
  }

  return getAnalyticsDebugSnapshot();
}

export function getAnalyticsDebugSnapshot(): AnalyticsDebugSnapshot {
  const cfg = getAnalyticsConfig();
  return {
    brand: cfg.brandName,
    metaPixelId: cfg.metaPixelId,
    gtmContainerId: cfg.gtmContainerId,
    metaPixelManagedByGtm: cfg.metaPixelManagedByGtm,
    consent: getConsentState(),
    providers: {
      gtmLoaded: isGtmLoaded(),
      metaPixelLoaded: isMetaPixelLoaded(),
    },
    attribution: getStoredAttribution(),
    recentEvents: [...debugEventLog],
  };
}

function isDuplicateEvent(fingerprint: string, windowMs: number): boolean {
  const now = Date.now();
  const prev = recentEventFingerprints.get(fingerprint);
  if (prev !== undefined && now - prev < windowMs) {
    return true;
  }
  recentEventFingerprints.set(fingerprint, now);
  // Keep map compact
  if (recentEventFingerprints.size > 100) {
    for (const [k, ts] of recentEventFingerprints.entries()) {
      if (now - ts > 10_000) recentEventFingerprints.delete(k);
    }
  }
  return false;
}

export interface TrackEventOptions {
  /** Optional explicit deduplication key (e.g., orderNumber or eventId) */
  dedupeKey?: string;
  /** Deduplication time window in ms (default: 800ms) */
  dedupeWindowMs?: number;
}

/**
 * Core event dispatcher. Enforces consent, PII scrubbing, deduplication,
 * UTM attribution attachment (when permitted), and Meta/GTM dispatch routing.
 */
export function trackEvent(
  eventKey: StarVntEventKey,
  rawParams?: Record<string, unknown>,
  options?: TrackEventOptions,
): { sentToGtm: boolean; sentToMeta: boolean; skippedReason?: string; eventId: string } {
  const mapping = EVENT_REGISTRY[eventKey];
  const eventId = generateEventId(eventKey);
  const analyticsAllowed = hasAnalyticsConsent();
  const marketingAllowed = hasMarketingConsent();

  const sanitized = sanitizePayload(rawParams);
  const urlInfo = sanitizeTrackedUrl(
    typeof rawParams?.page_path === 'string' ? rawParams.page_path : undefined,
  );

  // Attach permitted attribution only on conversion events when marketing consent is granted
  const attribution =
    mapping.attachAttribution && marketingAllowed ? sanitizePayload(getStoredAttribution()) : {};

  const finalPayload: Record<string, unknown> = {
    ...urlInfo,
    ...attribution,
    ...sanitized,
    event_id: eventId,
  };

  if (!analyticsAllowed && !marketingAllowed) {
    recordDebugEntry({
      timestamp: new Date().toISOString(),
      eventKey,
      gtmEvent: mapping.gtmEvent,
      metaEvent: mapping.metaEvent,
      metaDispatchType: mapping.metaDispatchType,
      eventId,
      sentToGtm: false,
      sentToMeta: false,
      skippedReason: 'consent_denied',
      payload: finalPayload,
    });
    return { sentToGtm: false, sentToMeta: false, skippedReason: 'consent_denied', eventId };
  }

  const dedupeKey =
    options?.dedupeKey ??
    `${eventKey}:${JSON.stringify(sanitized)}:${urlInfo.page_path}`;

  if (isDuplicateEvent(dedupeKey, options?.dedupeWindowMs ?? 800)) {
    recordDebugEntry({
      timestamp: new Date().toISOString(),
      eventKey,
      gtmEvent: mapping.gtmEvent,
      metaEvent: mapping.metaEvent,
      metaDispatchType: mapping.metaDispatchType,
      eventId,
      sentToGtm: false,
      sentToMeta: false,
      skippedReason: 'deduplicated',
      payload: finalPayload,
    });
    return { sentToGtm: false, sentToMeta: false, skippedReason: 'deduplicated', eventId };
  }

  let sentToGtm = false;
  let sentToMeta = false;

  if (analyticsAllowed) {
    loadGoogleTagManager();
    sentToGtm = pushToDataLayer(mapping.gtmEvent, finalPayload);
  }

  if (marketingAllowed) {
    const cfg = getAnalyticsConfig();
    if (!cfg.metaPixelManagedByGtm) {
      loadMetaPixel();
      // Remove event_id from Meta params body because it is passed via the standard 4th eventID option
      const metaParams = { ...finalPayload };
      delete metaParams.event_id;
      sentToMeta = dispatchMetaPixelEvent(
        mapping.metaDispatchType,
        mapping.metaEvent,
        metaParams,
        eventId,
      );
    }
  }

  recordDebugEntry({
    timestamp: new Date().toISOString(),
    eventKey,
    gtmEvent: mapping.gtmEvent,
    metaEvent: mapping.metaEvent,
    metaDispatchType: mapping.metaDispatchType,
    eventId,
    sentToGtm,
    sentToMeta,
    payload: finalPayload,
  });

  return { sentToGtm, sentToMeta, eventId };
}

/**
 * Tracks initial page loads and SPA route transitions cleanly.
 * Deduplicates React StrictMode double-effects and redundant same-path calls.
 */
export function trackPageView(params?: {
  path?: string;
  title?: string;
  routeName?: string;
  force?: boolean;
}): { sentToGtm: boolean; sentToMeta: boolean; skippedReason?: string } {
  const urlInfo = sanitizeTrackedUrl(params?.path);
  const pageTitle =
    params?.title || (typeof document !== 'undefined' ? document.title : 'STARVNT');

  if (!hasAnalyticsConsent() && !hasMarketingConsent()) {
    pendingInitialPageView = {
      path: urlInfo.page_path,
      title: pageTitle,
      routeName: params?.routeName,
    };
    return trackEvent('page_view', {
      page_path: urlInfo.page_path,
      page_title: pageTitle,
      route_name: params?.routeName,
    });
  }

  const now = Date.now();
  if (!params?.force && lastTrackedPagePath === urlInfo.page_path && now - lastTrackedPageTs < 1500) {
    return { sentToGtm: false, sentToMeta: false, skippedReason: 'duplicate_page_view' };
  }

  lastTrackedPagePath = urlInfo.page_path;
  lastTrackedPageTs = now;
  pendingInitialPageView = null;

  return trackEvent(
    'page_view',
    {
      page_path: urlInfo.page_path,
      page_title: pageTitle,
      route_name: params?.routeName,
    },
    { dedupeKey: `page_view:${urlInfo.page_path}`, dedupeWindowMs: 1200 },
  );
}

// ============================================================================
// Typed Conversion Helpers (Real Verified Actions Only)
// ============================================================================

export function trackViewContent(params: {
  content_name: string;
  content_category: string;
  content_type?: string;
  content_id?: string;
}) {
  return trackEvent('view_content', params);
}

export function trackRegistration(params?: {
  method?: string;
  account_role?: string;
  source?: string;
}) {
  return trackEvent('sign_up', {
    method: params?.method || 'email_password',
    account_role: params?.account_role || 'CLIENT',
    source: params?.source || 'auth_page',
    pricing_tier: 'free',
  });
}

export function trackVendorRegistration(params?: {
  method?: string;
  business_city?: string;
}) {
  return trackEvent('vendor_registration', {
    method: params?.method || 'email_password',
    account_role: 'VENDOR',
    content_name: 'vendor_partner_registration',
    business_city: params?.business_city,
  });
}

export function trackLogin(params?: {
  method?: string;
  account_role?: string;
  source?: string;
}) {
  return trackEvent('login', {
    method: params?.method || 'email_password',
    account_role: params?.account_role || 'CLIENT',
    source: params?.source || 'auth_page',
  });
}

export function trackLead(params: {
  lead_type: string;
  service_name?: string;
  service_id?: string;
  vendor_id?: string;
  value?: number;
  currency?: string;
}) {
  return trackEvent('generate_lead', {
    lead_type: params.lead_type,
    content_name: params.service_name || params.lead_type,
    content_category: 'verified_vendor_service',
    service_id: params.service_id,
    vendor_id: params.vendor_id,
    value: typeof params.value === 'number' && params.value > 0 ? params.value : undefined,
    currency: typeof params.value === 'number' && params.value > 0 ? params.currency || 'INR' : undefined,
  });
}

export function trackWhatsAppClick(params?: {
  context?: string;
  event_category?: string;
  locale?: string;
}) {
  return trackEvent('whatsapp_click', {
    channel: 'whatsapp',
    context: params?.context || 'share_dialog',
    event_category: params?.event_category,
    locale: params?.locale,
  });
}

export function trackInvitationStarted(params?: {
  builder_mode?: 'guided_wizard' | 'aura_ai';
  event_category?: string;
  theme_key?: string;
  locale?: string;
}) {
  return trackEvent(
    'invitation_started',
    {
      builder_mode: params?.builder_mode || 'guided_wizard',
      event_category: params?.event_category,
      theme_key: params?.theme_key,
      locale: params?.locale,
      pricing_tier: 'free',
    },
    { dedupeWindowMs: 2500 },
  );
}

export function trackInvitationCreated(params: {
  invitation_id?: string;
  event_category?: string;
  theme_key?: string;
  locale?: string;
  builder_mode?: 'guided_wizard' | 'aura_ai' | 'advanced_studio';
}) {
  return trackEvent(
    'invitation_created',
    {
      invitation_id: params.invitation_id,
      event_category: params.event_category,
      theme_key: params.theme_key,
      locale: params.locale,
      builder_mode: params.builder_mode || 'guided_wizard',
      pricing_tier: 'free',
    },
    {
      dedupeKey: params.invitation_id ? `invitation_created:${params.invitation_id}` : undefined,
      dedupeWindowMs: 60_000,
    },
  );
}

export function trackInvitationPreview(params?: {
  preview_type?: 'builder_step' | 'sample_modal' | 'live_preview';
  event_category?: string;
  theme_key?: string;
  locale?: string;
}) {
  return trackEvent('invitation_preview', {
    preview_type: params?.preview_type || 'builder_step',
    event_category: params?.event_category,
    theme_key: params?.theme_key,
    locale: params?.locale,
  });
}

/**
 * Tracks a confirmed invitation publish. Strictly kept as a non-purchase custom event
 * because digital invitation creation & publishing on STARVNT INVITE is 100% free.
 */
export function trackInvitationPublished(params: {
  invitation_id?: string;
  event_category?: string;
  theme_key?: string;
  locale?: string;
  visibility?: string;
}) {
  return trackEvent(
    'invitation_published',
    {
      invitation_id: params.invitation_id,
      event_category: params.event_category,
      theme_key: params.theme_key,
      locale: params.locale,
      visibility: params.visibility || 'UNLISTED',
      pricing_tier: 'free',
    },
    {
      dedupeKey: params.invitation_id ? `invitation_published:${params.invitation_id}` : undefined,
      dedupeWindowMs: 10_000,
    },
  );
}

export function trackShare(params: {
  method: 'whatsapp' | 'copy_link' | 'native_share' | 'download_card' | 'print_pdf' | 'open_live_link';
  event_category?: string;
  locale?: string;
}) {
  return trackEvent('share', {
    method: params.method,
    event_category: params.event_category,
    locale: params.locale,
  });
}

export function trackRSVP(params?: {
  event_category?: string;
  locale?: string;
  rsvp_mode?: string;
  attending?: boolean;
}) {
  return trackEvent('rsvp_completed', {
    event_category: params?.event_category,
    locale: params?.locale,
    rsvp_mode: params?.rsvp_mode,
    attending: params?.attending,
  });
}

export function trackCheckoutStarted(params: {
  order_number?: string;
  service_name?: string;
  value: number;
  currency?: string;
}) {
  if (!Number.isFinite(params.value) || params.value <= 0) {
    return { sentToGtm: false, sentToMeta: false, skippedReason: 'zero_value_not_checkout', eventId: '' };
  }
  return trackEvent(
    'begin_checkout',
    {
      order_number: params.order_number,
      content_name: params.service_name || 'vendor_booking_order',
      content_category: 'paid_vendor_service',
      value: Number(params.value.toFixed(2)),
      currency: params.currency || 'INR',
    },
    {
      dedupeKey: params.order_number ? `begin_checkout:${params.order_number}` : undefined,
      dedupeWindowMs: 60_000,
    },
  );
}

/**
 * Strictly tracks confirmed PAID commerce transactions ONLY.
 * Refuses zero/negative values so free invitations are never reported as Purchase.
 */
export function trackPurchase(params: {
  transaction_id: string;
  value: number;
  currency?: string;
  service_name?: string;
  payment_verified: boolean;
}) {
  if (!params.payment_verified || !params.transaction_id || !Number.isFinite(params.value) || params.value <= 0) {
    return {
      sentToGtm: false,
      sentToMeta: false,
      skippedReason: 'unverified_or_free_purchase_blocked',
      eventId: '',
    };
  }

  return trackEvent(
    'purchase',
    {
      transaction_id: params.transaction_id,
      value: Number(params.value.toFixed(2)),
      currency: params.currency || 'INR',
      content_name: params.service_name || 'verified_vendor_booking',
      content_category: 'paid_vendor_service',
      content_type: 'service_booking',
    },
    {
      dedupeKey: `purchase:${params.transaction_id}`,
      dedupeWindowMs: 3_600_000,
    },
  );
}

// ============================================================================
// STARVNT Welcome Rewards & Physical Office Lucky Coupon Funnel Helpers
// (Strictly PII-free — never transmits coupon tokens, phone numbers, or names)
// ============================================================================

export function trackWelcomeRewardsView(params?: { locale?: string; campaign_status?: string }) {
  return trackEvent(
    'welcome_rewards_view',
    {
      locale: params?.locale || 'en',
      campaign_status: params?.campaign_status,
      campaign_type: 'physical_office_lucky_coupon',
    },
    { dedupeKey: 'welcome_rewards_view', dedupeWindowMs: 5000 },
  );
}

export function trackWelcomeGiftRevealed(params?: { renderer?: '3d' | '2d'; locale?: string }) {
  return trackEvent(
    'welcome_gift_revealed',
    {
      renderer: params?.renderer || '3d',
      locale: params?.locale || 'en',
    },
    { dedupeKey: 'welcome_gift_revealed', dedupeWindowMs: 60_000 },
  );
}

export function trackOfferDetailsViewed(params: { offer_key: string; category: string; locale?: string }) {
  return trackEvent('offer_details_viewed', {
    offer_key: params.offer_key,
    content_category: params.category,
    locale: params.locale || 'en',
  });
}

export function trackLuckyCouponSelected(params: { offer_key: string; category: string }) {
  return trackEvent('lucky_coupon_selected', {
    offer_key: params.offer_key,
    content_category: params.category,
  });
}

export function trackCouponClaimStarted(params: { offer_key: string }) {
  return trackEvent('coupon_claim_started', {
    offer_key: params.offer_key,
    redemption_mode: 'physical_office_madhyamgram',
  });
}

export function trackCouponClaimCompleted(params: { offer_key: string; campaign_key?: string }) {
  return trackEvent(
    'coupon_claim_completed',
    {
      offer_key: params.offer_key,
      campaign_key: params.campaign_key || 'starvnt-office-lucky-coupon-2026',
      redemption_mode: 'physical_office_madhyamgram',
      pricing_tier: 'free_campaign_coupon',
    },
    { dedupeKey: `coupon_claim_completed:${params.offer_key}`, dedupeWindowMs: 60_000 },
  );
}

export function trackCouponClaimVerified(params: { offer_key?: string }) {
  return trackEvent('coupon_claim_verified', {
    offer_key: params.offer_key,
    redemption_mode: 'physical_office_madhyamgram',
  });
}

export function trackRewardRedeemed(params: { offer_key?: string }) {
  return trackEvent('reward_redeemed', {
    offer_key: params.offer_key,
    redemption_mode: 'physical_office_madhyamgram',
  });
}

export function trackOfficeDirectionsClick(params?: { source?: string }) {
  return trackEvent('office_directions_click', {
    source: params?.source || 'welcome_rewards',
    office_city: 'Madhyamgram_Kolkata',
  });
}

export function trackOfficeVisitRegistered(params: { event_category: string; interested_offer_key?: string }) {
  return trackEvent('office_visit_registered', {
    event_category: params.event_category,
    interested_offer_key: params.interested_offer_key,
    office_city: 'Madhyamgram_Kolkata',
  });
}

export function trackCouponWalletViewed(params?: { coupon_count?: number }) {
  return trackEvent(
    'coupon_wallet_viewed',
    {
      coupon_count: params?.coupon_count ?? 0,
    },
    { dedupeKey: 'coupon_wallet_viewed', dedupeWindowMs: 3000 },
  );
}

export function trackRewardsInquirySubmitted(params: {
  lead_source: string;
  interested_service: string;
  event_category?: string;
}) {
  return trackEvent('rewards_inquiry_submitted', {
    lead_source: params.lead_source,
    content_name: params.interested_service,
    content_category: params.event_category || 'event_service',
  });
}

export function trackCallButtonClicked(params?: { context?: string }) {
  return trackEvent('call_button_clicked', {
    channel: 'phone_call_only',
    context: params?.context || 'welcome_rewards_office',
  });
}

export function trackContinueToFreeInvitation(params?: { source?: string; claimed_coupon?: boolean }) {
  return trackEvent('continue_to_free_invitation', {
    source: params?.source || 'welcome_rewards',
    claimed_coupon: Boolean(params?.claimed_coupon),
  });
}

// ============================================================================
// STARVNT Welcome Rewards 4.0 — Smart Coupon Application Engine Helpers
// (Strictly PII-free: never transmits raw coupon codes, names, or phones)
// ============================================================================

export function trackCouponSectionViewed(params?: { source?: string; locale?: string }) {
  return trackEvent(
    'coupon_section_viewed',
    {
      source: params?.source || 'welcome_rewards',
      locale: params?.locale || 'en',
    },
    { dedupeKey: `coupon_section_viewed:${params?.source || 'welcome_rewards'}`, dedupeWindowMs: 5000 },
  );
}

export function trackCouponApplyStarted(params?: { entry_method?: 'manual' | 'paste' | 'qr_scan' | 'qr_upload' }) {
  return trackEvent('coupon_apply_started', {
    entry_method: params?.entry_method || 'manual',
  });
}

export function trackCouponApplySuccess(params: {
  coupon_type: string;
  office_visit_required: boolean;
  entry_method?: 'manual' | 'paste' | 'qr_scan' | 'qr_upload';
}) {
  return trackEvent('coupon_apply_success', {
    coupon_type: params.coupon_type,
    office_visit_required: params.office_visit_required,
    entry_method: params.entry_method || 'manual',
    pricing_tier: 'campaign_coupon',
  });
}

export function trackCouponApplyFailed(params: { reason_code: string }) {
  return trackEvent('coupon_apply_failed', {
    reason_code: params.reason_code,
  });
}

export function trackCouponQrScanStarted(params?: { mode?: 'camera' | 'image_upload' }) {
  return trackEvent('coupon_qr_scan_started', {
    scan_mode: params?.mode || 'camera',
  });
}

export function trackCouponRewardRevealed(params: { coupon_type: string; office_visit_required: boolean }) {
  return trackEvent('coupon_reward_revealed', {
    coupon_type: params.coupon_type,
    office_visit_required: params.office_visit_required,
  });
}

export function trackOfficeVisitRequested(params?: { source?: string; coupon_type?: string }) {
  return trackEvent('office_visit_requested', {
    source: params?.source || 'apply_coupon',
    coupon_type: params?.coupon_type,
    office_city: 'Madhyamgram_Kolkata',
  });
}

// ============================================================================
// STARVNT Welcome Rewards 5.0 — The Royal Reward Reveal Helpers
// (Strictly PII-free; maps verified consultation inquiries to Lead, never Purchase)
// ============================================================================

export function trackWelcomeRewardsSkipped(params?: { source?: string; locale?: string }) {
  return trackEvent('welcome_rewards_skipped', {
    source: params?.source || 'skip_button',
    locale: params?.locale || 'en',
  });
}

export function trackSignatureOfferViewed(params: { offer_key: string; category: string; destination?: string }) {
  return trackEvent('signature_offer_viewed', {
    offer_key: params.offer_key,
    content_category: params.category,
    destination: params.destination,
  });
}

export function trackOfferDetailsOpened(params: { offer_key: string; category: string; locale?: string }) {
  return trackEvent('offer_details_opened', {
    offer_key: params.offer_key,
    content_category: params.category,
    locale: params.locale || 'en',
  });
}

export function trackOfferCategoryInquirySubmitted(params: {
  category: string;
  interested_service: string;
  destination?: string;
}) {
  const keyMap: Record<
    string,
    | 'photography_inquiry_submitted'
    | 'wedding_package_inquiry_submitted'
    | 'decor_inquiry_submitted'
    | 'honeymoon_inquiry_submitted'
    | 'emi_inquiry_submitted'
  > = {
    photography: 'photography_inquiry_submitted',
    wedding_package: 'wedding_package_inquiry_submitted',
    decor: 'decor_inquiry_submitted',
    honeymoon: 'honeymoon_inquiry_submitted',
    emi: 'emi_inquiry_submitted',
  };
  const eventKey = keyMap[params.category] || 'rewards_inquiry_submitted';
  return trackEvent(eventKey, {
    content_name: params.interested_service,
    content_category: params.category,
    destination: params.destination,
  });
}

// ============================================================================
// STARVNT Guest Intelligence 2.0 — Event Command Center Helpers
// (Strictly PII-free: never transmits guest names, emails, phones, or allergies)
// ============================================================================

export function trackGuestIntelligenceOpened(params?: { module_tab?: string; event_category?: string }) {
  return trackEvent(
    'guest_intelligence_opened',
    {
      module_tab: params?.module_tab || 'overview',
      event_category: params?.event_category,
    },
    { dedupeKey: `gi_open:${params?.module_tab || 'overview'}`, dedupeWindowMs: 4000 },
  );
}

export function trackGuestListCreated(params?: { party_count?: number }) {
  return trackEvent('guest_list_created', {
    party_count: params?.party_count ?? 1,
  });
}

export function trackGuestImportCompleted(params: { imported_count: number; skipped_count?: number }) {
  return trackEvent('guest_import_completed', {
    imported_count: params.imported_count,
    skipped_count: params.skipped_count ?? 0,
  });
}

export function trackInvitationLinkGenerated(params?: { action?: 'copy' | 'regenerate' }) {
  return trackEvent('invitation_link_generated', {
    action: params?.action || 'copy',
  });
}

export function trackRsvpManagementOpened(params?: { event_category?: string }) {
  return trackEvent('rsvp_management_opened', {
    event_category: params?.event_category,
  });
}

export function trackCateringPlanCreated(params?: { meal_type?: string; linked_to_budget?: boolean }) {
  return trackEvent('catering_plan_created', {
    meal_type: params?.meal_type,
    linked_to_budget: Boolean(params?.linked_to_budget),
  });
}

export function trackSeatingPlanCreated(params?: { mode?: 'manual' | 'aura_proposal' }) {
  return trackEvent('seating_plan_created', {
    mode: params?.mode || 'manual',
  });
}

export function trackAccommodationPlanCreated(params?: { entity?: 'property' | 'room' | 'allocation' }) {
  return trackEvent('accommodation_plan_created', {
    entity: params?.entity || 'allocation',
  });
}

export function trackTransportPlanCreated(params?: { entity?: 'vehicle' | 'driver' | 'trip' }) {
  return trackEvent('transport_plan_created', {
    entity: params?.entity || 'trip',
  });
}

export function trackCheckInModuleEnabled(params?: { mode?: 'qr_scan' | 'manual_checkin' | 'pass_generated' }) {
  return trackEvent('checkin_module_enabled', {
    mode: params?.mode || 'qr_scan',
  });
}

export function trackBudgetPlanCreated(params?: { category?: string }) {
  return trackEvent('budget_plan_created', {
    category: params?.category || 'other',
  });
}

export function trackReportExported(params: { report_type: string; format?: 'csv' | 'print' }) {
  return trackEvent('report_exported', {
    report_type: params.report_type,
    format: params.format || 'csv',
  });
}

export function trackAuraInsightRequested(params?: { intent?: string }) {
  return trackEvent('aura_insight_requested', {
    intent: params?.intent || 'general',
  });
}

export function __resetAnalyticsForTests(): void {
  if (unsubscribeConsentHandler) {
    unsubscribeConsentHandler();
    unsubscribeConsentHandler = null;
  }
  initialized = false;
  lastTrackedPagePath = null;
  lastTrackedPageTs = 0;
  pendingInitialPageView = null;
  recentEventFingerprints.clear();
  debugEventLog.length = 0;
  clearStoredAttribution();
  __resetGtmForTests();
  __resetMetaPixelForTests();
}

export {
  acceptAllConsent,
  getConsentState,
  hasAnalyticsConsent,
  hasMarketingConsent,
  openConsentPreferencesModal,
  rejectOptionalConsent,
  saveConsentPreferences,
  subscribeConsent,
  withdrawConsent,
};
