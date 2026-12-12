import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GTM_CONTAINER_ID,
  DEFAULT_META_PIXEL_ID,
  getAnalyticsConfig,
  resetAnalyticsConfigOverride,
  setAnalyticsConfigOverride,
} from '../src/analytics/config.ts';
import {
  __resetConsentForTests,
  acceptAllConsent,
  getConsentState,
  rejectOptionalConsent,
  saveConsentPreferences,
  withdrawConsent,
} from '../src/analytics/consent.ts';
import {
  extractAttributionFromSearch,
  sanitizePayload,
  sanitizeTrackedUrl,
} from '../src/analytics/events.ts';
import {
  __resetAnalyticsForTests,
  captureAttributionFromLocation,
  getAnalyticsDebugSnapshot,
  getStoredAttribution,
  initializeAnalytics,
  trackCallButtonClicked,
  trackCateringPlanCreated,
  trackCheckoutStarted,
  trackCouponApplyFailed,
  trackCouponApplyStarted,
  trackCouponApplySuccess,
  trackCouponClaimCompleted,
  trackCouponQrScanStarted,
  trackCouponRewardRevealed,
  trackCouponSectionViewed,
  trackGuestIntelligenceOpened,
  trackGuestListCreated,
  trackInvitationPublished,
  trackLead,
  trackLogin,
  trackOfferCategoryInquirySubmitted,
  trackOfferDetailsOpened,
  trackOfficeDirectionsClick,
  trackOfficeVisitRequested,
  trackSignatureOfferViewed,
  trackWelcomeRewardsSkipped,
  trackPageView,
  trackPurchase,
  trackRegistration,
  trackReportExported,
  trackSeatingPlanCreated,
  trackShare,
  trackVendorRegistration,
  trackWelcomeRewardsView,
  trackWhatsAppClick,
} from '../src/analytics/analytics.ts';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, val: string): void {
    this.map.set(key, String(val));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

interface FakeScriptNode {
  id: string;
  async: boolean;
  src: string;
  onerror: (() => void) | null;
  parentNode: { removeChild: (el: FakeScriptNode) => void } | null;
}

function installFakeBrowser(initialUrl = 'https://starvnt.com/?utm_source=meta&utm_campaign=free_wedding&fbclid=fb123&token=secret999') {
  const scripts: FakeScriptNode[] = [];
  const head = {
    appendChild(node: FakeScriptNode) {
      node.parentNode = {
        removeChild(target: FakeScriptNode) {
          const idx = scripts.indexOf(target);
          if (idx >= 0) scripts.splice(idx, 1);
        },
      };
      scripts.push(node);
      return node;
    },
  };

  const parsed = new URL(initialUrl);
  const fakeWindow: Record<string, unknown> = {
    location: {
      href: parsed.href,
      origin: parsed.origin,
      pathname: parsed.pathname,
      search: parsed.search,
    },
    localStorage: new MemoryStorage(),
    sessionStorage: new MemoryStorage(),
    dataLayer: [],
  };

  const fakeDocument: Record<string, unknown> = {
    title: 'STARVNT — Digital Invitations',
    head,
    getElementsByTagName: (tag: string) => (tag === 'head' ? [head] : []),
    createElement: () => ({ id: '', async: false, src: '', onerror: null, parentNode: null }),
    getElementById: (id: string) => scripts.find((s) => s.id === id) || null,
    querySelector: (selector: string) => {
      const match = selector.match(/src\*="([^"]+)"/);
      if (!match) return null;
      return scripts.find((s) => s.src.includes(match[1])) || null;
    },
  };

  (globalThis as Record<string, unknown>).window = fakeWindow;
  (globalThis as Record<string, unknown>).document = fakeDocument;

  return { scripts, fakeWindow, fakeDocument };
}

describe('STARVNT Meta Pixel & Google Tag Manager Analytics Suite', () => {
  beforeEach(() => {
    installFakeBrowser();
    resetAnalyticsConfigOverride();
    __resetAnalyticsForTests();
    __resetConsentForTests();
  });

  it('uses exact verified StarVnt credentials without inventing GA IDs', () => {
    const cfg = getAnalyticsConfig();
    assert.equal(cfg.metaPixelId, '1694475908953355');
    assert.equal(cfg.gtmContainerId, 'GTM-PWG3DN52');
    assert.equal(DEFAULT_META_PIXEL_ID, '1694475908953355');
    assert.equal(DEFAULT_GTM_CONTAINER_ID, 'GTM-PWG3DN52');
    assert.equal(cfg.brandName, 'StarVnt Entertainment');
    assert.equal(cfg.metaPixelManagedByGtm, false);
  });

  it('blocks GTM, Meta Pixel, and UTM persistence by default until explicit consent is granted', () => {
    const { scripts, fakeWindow } = installFakeBrowser();
    initializeAnalytics();

    assert.equal(getConsentState().status, 'unset');
    assert.equal(scripts.length, 0, 'No optional GTM or Meta scripts should load before consent');
    assert.equal(typeof fakeWindow.fbq, 'undefined');
    assert.deepEqual(getStoredAttribution(), {});

    const res = trackPageView({ path: '/templates' });
    assert.equal(res.sentToGtm, false);
    assert.equal(res.sentToMeta, false);
    assert.equal(res.skippedReason, 'consent_denied');
  });

  it('loads GTM-PWG3DN52 & Meta Pixel 1694475908953355 once after Accept All and flushes initial PageView without duplicates', () => {
    const { scripts, fakeWindow } = installFakeBrowser();
    initializeAnalytics();
    trackPageView({ path: '/templates', routeName: 'templates' });

    acceptAllConsent();

    assert.equal(scripts.length, 2, 'Exactly one GTM script and one Meta Pixel script should load');
    assert.ok(scripts.some((s) => s.src.includes('googletagmanager.com/gtm.js?id=GTM-PWG3DN52')));
    assert.ok(scripts.some((s) => s.src.includes('connect.facebook.net/en_US/fbevents.js')));

    const fbqQueue = (fakeWindow.fbq as { queue?: unknown[][] })?.queue || [];
    const initCalls = fbqQueue.filter((args) => args[0] === 'init' && args[1] === '1694475908953355');
    const pageViews = fbqQueue.filter((args) => args[0] === 'track' && args[1] === 'PageView');
    assert.equal(initCalls.length, 1, 'Meta Pixel init must run once');
    assert.equal(pageViews.length, 1, 'Initial PageView must fire once on consent grant');

    // React StrictMode duplicate PageView protection on same route
    const dup = trackPageView({ path: '/templates', routeName: 'templates' });
    assert.equal(dup.sentToGtm, false);
    assert.equal(dup.sentToMeta, false);
    assert.equal(dup.skippedReason, 'duplicate_page_view');

    // UTM attribution captured and persisted after marketing consent
    const attr = getStoredAttribution();
    assert.equal(attr.utm_source, 'meta');
    assert.equal(attr.utm_campaign, 'free_wedding');
    assert.equal(attr.fbclid, 'fb123');
  });

  it('prevents duplicate Meta Pixel execution when metaPixelManagedByGtm is enabled', () => {
    const { scripts, fakeWindow } = installFakeBrowser();
    setAnalyticsConfigOverride({ metaPixelManagedByGtm: true });
    initializeAnalytics();
    acceptAllConsent();

    assert.equal(scripts.length, 1, 'Only GTM script should load when GTM manages Meta Pixel');
    assert.ok(scripts[0].src.includes('GTM-PWG3DN52'));
    assert.equal(typeof fakeWindow.fbq, 'undefined');

    const reg = trackRegistration({ method: 'email_password' });
    assert.equal(reg.sentToGtm, true);
    assert.equal(reg.sentToMeta, false, 'Direct Meta fbq dispatch must be skipped when managed by GTM');
  });

  it('revokes consent, clears persisted UTM attribution, and halts optional tracking on Withdraw/Reject', () => {
    const { fakeWindow } = installFakeBrowser();
    initializeAnalytics();
    acceptAllConsent();
    assert.equal(getStoredAttribution().utm_source, 'meta');

    withdrawConsent();

    assert.equal(getConsentState().analytics, false);
    assert.equal(getConsentState().marketing, false);
    assert.deepEqual(getStoredAttribution(), {}, 'UTM attribution must be cleared on withdraw');

    const fbqQueue = (fakeWindow.fbq as { queue?: unknown[][] })?.queue || [];
    assert.ok(fbqQueue.some((args) => args[0] === 'consent' && args[1] === 'revoke'));

    const blocked = trackWhatsAppClick({ context: 'share_dialog' });
    assert.equal(blocked.sentToGtm, false);
    assert.equal(blocked.sentToMeta, false);
    assert.equal(blocked.skippedReason, 'consent_denied');

    rejectOptionalConsent();
    assert.deepEqual(captureAttributionFromLocation('?utm_source=ig&gclid=gg1'), {});
  });

  it('respects granular preferences (Analytics ON, Marketing OFF)', () => {
    const { scripts } = installFakeBrowser();
    initializeAnalytics();
    saveConsentPreferences({ analytics: true, marketing: false });

    assert.equal(scripts.length, 1);
    assert.ok(scripts[0].src.includes('GTM-PWG3DN52'));

    const res = trackShare({ method: 'copy_link', locale: 'bn' });
    assert.equal(res.sentToGtm, true);
    assert.equal(res.sentToMeta, false);
    assert.deepEqual(getStoredAttribution(), {});
  });

  it('strictly scrubs PII fields and sensitive URL query parameters before dispatch', () => {
    const cleanedUrl = sanitizeTrackedUrl(
      'https://starvnt.com/i/private-invite?token=abc123&invite=xyz&email=host@example.com&utm_source=meta&lang=bn',
    );
    assert.ok(!cleanedUrl.page_path.includes('token='));
    assert.ok(!cleanedUrl.page_path.includes('invite='));
    assert.ok(!cleanedUrl.page_path.includes('email='));
    assert.ok(cleanedUrl.page_path.includes('utm_source=meta'));
    assert.ok(cleanedUrl.page_path.includes('lang=bn'));

    const cleanedPayload = sanitizePayload({
      event_category: 'wedding',
      email: 'user@example.com',
      phone: '+919830012345',
      password: 'SecretPassword123',
      guestName: 'Rohan Sen',
      custom_note: 'Call me at +91 98300 12345',
      contact_hint: 'reach test@starvnt.com',
      locale: 'bn',
    });

    assert.deepEqual(cleanedPayload, {
      event_category: 'wedding',
      locale: 'bn',
    });

    const parsedAttr = extractAttributionFromSearch('?utm_source=meta&utm_term=bengali+wedding&gclid=abc_123&email=bad@test.com');
    assert.equal(parsedAttr.utm_source, 'meta');
    assert.equal(parsedAttr.utm_term, 'bengali wedding');
    assert.equal(parsedAttr.gclid, 'abc_123');
    assert.equal((parsedAttr as Record<string, unknown>).email, undefined);
  });

  it('maps real standard & custom conversion events cleanly and never reports free invitations as Purchase', () => {
    const { fakeWindow } = installFakeBrowser();
    initializeAnalytics();
    acceptAllConsent();

    trackRegistration({ method: 'email_password', account_role: 'CLIENT' });
    trackLogin({ method: 'email_password', account_role: 'CLIENT' });
    trackVendorRegistration({ business_city: 'Kolkata' });
    trackLead({ lead_type: 'vendor_service_enquiry', service_name: 'Photography', value: 45000, currency: 'INR' });
    trackWhatsAppClick({ context: 'invite_share_dialog', locale: 'en' });
    trackInvitationPublished({ invitation_id: 'inv_1', event_category: 'wedding', visibility: 'UNLISTED' });
    trackCheckoutStarted({ order_number: 'ORD-101', service_name: 'Photography', value: 45000, currency: 'INR' });

    // Free or unverified purchase attempts MUST be blocked
    const blockedFree = trackPurchase({
      transaction_id: 'FREE-INV-1',
      value: 0,
      currency: 'INR',
      payment_verified: true,
    });
    assert.equal(blockedFree.sentToMeta, false);
    assert.equal(blockedFree.skippedReason, 'unverified_or_free_purchase_blocked');

    const blockedUnverified = trackPurchase({
      transaction_id: 'ORD-101',
      value: 45000,
      currency: 'INR',
      payment_verified: false,
    });
    assert.equal(blockedUnverified.sentToMeta, false);

    // Verified paid vendor order succeeds once and deduplicates repeat calls
    const verifiedPaid = trackPurchase({
      transaction_id: 'ORD-101',
      value: 45000,
      currency: 'INR',
      service_name: 'Photography',
      payment_verified: true,
    });
    assert.equal(verifiedPaid.sentToGtm, true);
    assert.equal(verifiedPaid.sentToMeta, true);

    const dupPaid = trackPurchase({
      transaction_id: 'ORD-101',
      value: 45000,
      currency: 'INR',
      service_name: 'Photography',
      payment_verified: true,
    });
    assert.equal(dupPaid.skippedReason, 'deduplicated');

    const fbqQueue = (fakeWindow.fbq as { queue?: unknown[][] })?.queue || [];
    assert.ok(fbqQueue.some((a) => a[0] === 'track' && a[1] === 'CompleteRegistration'));
    assert.ok(fbqQueue.some((a) => a[0] === 'trackCustom' && a[1] === 'LoginSuccess'));
    assert.ok(fbqQueue.some((a) => a[0] === 'track' && a[1] === 'Lead'));
    assert.ok(fbqQueue.some((a) => a[0] === 'track' && a[1] === 'Contact'));
    assert.ok(fbqQueue.some((a) => a[0] === 'trackCustom' && a[1] === 'InvitationPublished'));
    assert.ok(fbqQueue.some((a) => a[0] === 'track' && a[1] === 'InitiateCheckout'));

    const purchaseCalls = fbqQueue.filter((a) => a[0] === 'track' && a[1] === 'Purchase');
    assert.equal(purchaseCalls.length, 1, 'Exactly one verified paid Purchase should fire');

    const snapshot = getAnalyticsDebugSnapshot();
    assert.equal(snapshot.providers.gtmLoaded, true);
    assert.equal(snapshot.providers.metaPixelLoaded, true);
    assert.ok(snapshot.recentEvents.length >= 8);
  });

  it('tracks Welcome Rewards & Physical Office Lucky Coupon funnel events cleanly without PII or fake Purchase counts', () => {
    const { fakeWindow } = installFakeBrowser();
    initializeAnalytics();
    acceptAllConsent();

    const r1 = trackWelcomeRewardsView({ locale: 'bn', campaign_status: 'ACTIVE' });
    const r2 = trackOfficeDirectionsClick({ source: 'location_card' });
    const r3 = trackCallButtonClicked({ context: 'welcome_rewards_office_card' });
    const r4 = trackCouponClaimCompleted({
      campaign_key: 'starvnt-office-lucky-coupon-2026',
      offer_key: 'free-pre-post-wedding-shoot',
    });

    assert.equal(r1.sentToGtm, true);
    assert.equal(r2.sentToGtm, true);
    assert.equal(r3.sentToMeta, true);
    assert.equal(r4.sentToMeta, true);

    const fbqQueue = (fakeWindow.fbq as { queue?: unknown[][] })?.queue || [];
    assert.ok(fbqQueue.some((a) => a[0] === 'trackCustom' && a[1] === 'LuckyCouponClaimCompleted'));
    assert.ok(fbqQueue.some((a) => a[0] === 'trackCustom' && a[1] === 'OfficeDirectionsClicked'));
    assert.ok(fbqQueue.some((a) => a[0] === 'track' && a[1] === 'Contact'));
    assert.equal(
      fbqQueue.filter((a) => a[0] === 'track' && a[1] === 'Purchase').length,
      0,
      'Lucky Coupon claims must NEVER fire a paid Purchase event',
    );
  });

  it('tracks Welcome Rewards 4.0 coupon application and Guest Intelligence 2.0 events with consent gating and zero Purchase inflation', () => {
    const { fakeWindow } = installFakeBrowser();
    initializeAnalytics();

    // Blocked before consent
    const preConsent = trackGuestIntelligenceOpened({ event_category: 'wedding' });
    assert.equal(preConsent.sentToGtm, false);
    assert.equal(preConsent.skippedReason, 'consent_denied');

    acceptAllConsent();

    const c1 = trackCouponSectionViewed({ source: 'welcome_rewards' });
    const c2 = trackCouponApplyStarted({ entry_method: 'manual' });
    const c3 = trackCouponQrScanStarted({ mode: 'camera' });
    const c4 = trackCouponApplySuccess({ coupon_type: 'PERCENTAGE', office_visit_required: true });
    const c5 = trackCouponApplyFailed({ reason_code: 'EXPIRED_COUPON' });
    const c6 = trackCouponRewardRevealed({ coupon_type: 'PERCENTAGE', office_visit_required: true });
    const c7 = trackOfficeVisitRequested({ source: 'apply_coupon_card' });

    const g1 = trackGuestIntelligenceOpened({ module_tab: 'overview', event_category: 'wedding' });
    const g2 = trackGuestListCreated({ party_count: 1 });
    const g3 = trackCateringPlanCreated({ meal_type: 'DINNER', linked_to_budget: true });
    const g4 = trackSeatingPlanCreated({ mode: 'aura_proposal' });
    const g5 = trackReportExported({ report_type: 'master-guests' });

    for (const [label, r] of [
      ['c1', c1],
      ['c2', c2],
      ['c3', c3],
      ['c4', c4],
      ['c5', c5],
      ['c6', c6],
      ['c7', c7],
      ['g1', g1],
      ['g2', g2],
      ['g3', g3],
      ['g4', g4],
      ['g5', g5],
    ] as const) {
      assert.equal(r.sentToGtm, true, `${label} failed with skippedReason=${r.skippedReason}`);
    }

    const fbqQueue = (fakeWindow.fbq as { queue?: unknown[][] })?.queue || [];
    assert.equal(
      fbqQueue.filter((a) => a[0] === 'track' && a[1] === 'Purchase').length,
      0,
      'Coupon apply and Guest Intelligence actions must NEVER inflate Meta Purchase events',
    );
  });

  it('tracks Welcome Rewards 5.0 skip, signature destination showcase, offer details, and category Lead inquiries cleanly', () => {
    const { fakeWindow } = installFakeBrowser();
    initializeAnalytics();
    acceptAllConsent();

    const s1 = trackWelcomeRewardsSkipped({ source: 'top_bar_skip', locale: 'en' });
    const s2 = trackSignatureOfferViewed({
      offer_key: 'special-couple-honeymoon-package',
      category: 'honeymoon',
      destination: 'Darjeeling',
    });
    const s3 = trackOfferDetailsOpened({
      offer_key: 'special-couple-honeymoon-package',
      category: 'honeymoon',
      locale: 'en',
    });
    const s4 = trackOfferCategoryInquirySubmitted({
      category: 'honeymoon',
      interested_service: 'Special Couple Honeymoon Package',
      destination: 'Darjeeling',
    });
    const s5 = trackOfferCategoryInquirySubmitted({
      category: 'emi',
      interested_service: 'Easy EMI — Wedding Package',
    });

    for (const r of [s1, s2, s3, s4, s5]) {
      assert.equal(r.sentToGtm, true);
      assert.equal(r.sentToMeta, true);
    }

    const fbqQueue = (fakeWindow.fbq as { queue?: unknown[][] })?.queue || [];
    assert.ok(fbqQueue.some((a) => a[0] === 'trackCustom' && a[1] === 'WelcomeRewardsSkipped'));
    assert.ok(fbqQueue.some((a) => a[0] === 'trackCustom' && a[1] === 'SignatureOfferViewed'));
    assert.ok(fbqQueue.some((a) => a[0] === 'trackCustom' && a[1] === 'OfferDetailsOpened'));
    assert.equal(
      fbqQueue.filter((a) => a[0] === 'track' && a[1] === 'Lead').length,
      2,
      'Honeymoon & EMI inquiries should map to standard Meta Lead events',
    );
    assert.equal(
      fbqQueue.filter((a) => a[0] === 'track' && a[1] === 'Purchase').length,
      0,
      'Welcome Rewards 5.0 actions must NEVER fire paid Purchase events',
    );
  });
});
