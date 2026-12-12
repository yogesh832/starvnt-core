/**
 * Typed tracking event registry, Meta Pixel <-> GTM event mapping, and strict
 * PII/URL sanitizer for StarVnt Entertainment.
 */

import {
  ALLOWED_ATTRIBUTION_KEYS,
  BLOCKED_PII_KEYS,
  SENSITIVE_QUERY_PARAMS,
  type AttributionKey,
} from './config';

export type StarVntEventKey =
  | 'page_view'
  | 'view_content'
  | 'sign_up'
  | 'login'
  | 'generate_lead'
  | 'whatsapp_click'
  | 'invitation_started'
  | 'invitation_created'
  | 'invitation_preview'
  | 'invitation_published'
  | 'share'
  | 'rsvp_completed'
  | 'vendor_registration'
  | 'begin_checkout'
  | 'purchase'
  | 'welcome_rewards_view'
  | 'welcome_gift_revealed'
  | 'offer_details_viewed'
  | 'office_directions_click'
  | 'office_visit_registered'
  | 'lucky_coupon_selected'
  | 'coupon_claim_started'
  | 'coupon_claim_verified'
  | 'coupon_claim_completed'
  | 'coupon_wallet_viewed'
  | 'rewards_inquiry_submitted'
  | 'call_button_clicked'
  | 'continue_to_free_invitation'
  | 'reward_redeemed'
  // Welcome Rewards 4.0 — Smart Coupon Application Engine
  | 'coupon_section_viewed'
  | 'coupon_apply_started'
  | 'coupon_apply_success'
  | 'coupon_apply_failed'
  | 'coupon_qr_scan_started'
  | 'coupon_reward_revealed'
  | 'office_visit_requested'
  // Welcome Rewards 5.0 — The Royal Reward Reveal
  | 'welcome_rewards_skipped'
  | 'signature_offer_viewed'
  | 'offer_details_opened'
  | 'photography_inquiry_submitted'
  | 'wedding_package_inquiry_submitted'
  | 'decor_inquiry_submitted'
  | 'honeymoon_inquiry_submitted'
  | 'emi_inquiry_submitted'
  // Guest Intelligence 2.0 — Event Command Center
  | 'guest_intelligence_opened'
  | 'guest_list_created'
  | 'guest_import_completed'
  | 'invitation_link_generated'
  | 'rsvp_management_opened'
  | 'catering_plan_created'
  | 'seating_plan_created'
  | 'accommodation_plan_created'
  | 'transport_plan_created'
  | 'checkin_module_enabled'
  | 'budget_plan_created'
  | 'report_exported'
  | 'aura_insight_requested';

export interface EventMappingDefinition {
  gtmEvent: StarVntEventKey;
  metaEvent: string;
  metaDispatchType: 'track' | 'trackCustom';
  /** Whether this event represents a conversion that should attach permitted UTM/click attribution */
  attachAttribution: boolean;
}

export const EVENT_REGISTRY: Record<StarVntEventKey, EventMappingDefinition> = {
  page_view: {
    gtmEvent: 'page_view',
    metaEvent: 'PageView',
    metaDispatchType: 'track',
    attachAttribution: false,
  },
  view_content: {
    gtmEvent: 'view_content',
    metaEvent: 'ViewContent',
    metaDispatchType: 'track',
    attachAttribution: false,
  },
  sign_up: {
    gtmEvent: 'sign_up',
    metaEvent: 'CompleteRegistration',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  login: {
    gtmEvent: 'login',
    metaEvent: 'LoginSuccess',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  generate_lead: {
    gtmEvent: 'generate_lead',
    metaEvent: 'Lead',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  whatsapp_click: {
    gtmEvent: 'whatsapp_click',
    metaEvent: 'Contact',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  invitation_started: {
    gtmEvent: 'invitation_started',
    metaEvent: 'InvitationStarted',
    metaDispatchType: 'trackCustom',
    attachAttribution: true,
  },
  invitation_created: {
    gtmEvent: 'invitation_created',
    metaEvent: 'InvitationCreated',
    metaDispatchType: 'trackCustom',
    attachAttribution: true,
  },
  invitation_preview: {
    gtmEvent: 'invitation_preview',
    metaEvent: 'InvitationPreview',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  invitation_published: {
    gtmEvent: 'invitation_published',
    metaEvent: 'InvitationPublished',
    metaDispatchType: 'trackCustom',
    attachAttribution: true,
  },
  share: {
    gtmEvent: 'share',
    metaEvent: 'ShareInvitation',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  rsvp_completed: {
    gtmEvent: 'rsvp_completed',
    metaEvent: 'RSVPCompleted',
    metaDispatchType: 'trackCustom',
    attachAttribution: true,
  },
  vendor_registration: {
    gtmEvent: 'vendor_registration',
    metaEvent: 'CompleteRegistration',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  begin_checkout: {
    gtmEvent: 'begin_checkout',
    metaEvent: 'InitiateCheckout',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  purchase: {
    gtmEvent: 'purchase',
    metaEvent: 'Purchase',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  welcome_rewards_view: {
    gtmEvent: 'welcome_rewards_view',
    metaEvent: 'WelcomeRewardsViewed',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  welcome_gift_revealed: {
    gtmEvent: 'welcome_gift_revealed',
    metaEvent: 'WelcomeGiftRevealed',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  offer_details_viewed: {
    gtmEvent: 'offer_details_viewed',
    metaEvent: 'OfferDetailsViewed',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  office_directions_click: {
    gtmEvent: 'office_directions_click',
    metaEvent: 'OfficeDirectionsClicked',
    metaDispatchType: 'trackCustom',
    attachAttribution: true,
  },
  office_visit_registered: {
    gtmEvent: 'office_visit_registered',
    metaEvent: 'OfficeVisitRequested',
    metaDispatchType: 'trackCustom',
    attachAttribution: true,
  },
  lucky_coupon_selected: {
    gtmEvent: 'lucky_coupon_selected',
    metaEvent: 'LuckyCouponSelected',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  coupon_claim_started: {
    gtmEvent: 'coupon_claim_started',
    metaEvent: 'LuckyCouponClaimStarted',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  coupon_claim_verified: {
    gtmEvent: 'coupon_claim_verified',
    metaEvent: 'RewardVerified',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  coupon_claim_completed: {
    gtmEvent: 'coupon_claim_completed',
    metaEvent: 'LuckyCouponClaimCompleted',
    metaDispatchType: 'trackCustom',
    attachAttribution: true,
  },
  coupon_wallet_viewed: {
    gtmEvent: 'coupon_wallet_viewed',
    metaEvent: 'CouponWalletViewed',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  rewards_inquiry_submitted: {
    gtmEvent: 'rewards_inquiry_submitted',
    metaEvent: 'Lead',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  call_button_clicked: {
    gtmEvent: 'call_button_clicked',
    metaEvent: 'Contact',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  continue_to_free_invitation: {
    gtmEvent: 'continue_to_free_invitation',
    metaEvent: 'ContinueToFreeInvitation',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  reward_redeemed: {
    gtmEvent: 'reward_redeemed',
    metaEvent: 'RewardRedeemed',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  // Welcome Rewards 4.0
  coupon_section_viewed: {
    gtmEvent: 'coupon_section_viewed',
    metaEvent: 'CouponSectionViewed',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  coupon_apply_started: {
    gtmEvent: 'coupon_apply_started',
    metaEvent: 'CouponApplyStarted',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  coupon_apply_success: {
    gtmEvent: 'coupon_apply_success',
    metaEvent: 'CouponApplied',
    metaDispatchType: 'trackCustom',
    attachAttribution: true,
  },
  coupon_apply_failed: {
    gtmEvent: 'coupon_apply_failed',
    metaEvent: 'CouponApplyFailed',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  coupon_qr_scan_started: {
    gtmEvent: 'coupon_qr_scan_started',
    metaEvent: 'CouponQrScanStarted',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  coupon_reward_revealed: {
    gtmEvent: 'coupon_reward_revealed',
    metaEvent: 'CouponRewardRevealed',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  office_visit_requested: {
    gtmEvent: 'office_visit_requested',
    metaEvent: 'OfficeVisitRequested',
    metaDispatchType: 'trackCustom',
    attachAttribution: true,
  },
  // Welcome Rewards 5.0
  welcome_rewards_skipped: {
    gtmEvent: 'welcome_rewards_skipped',
    metaEvent: 'WelcomeRewardsSkipped',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  signature_offer_viewed: {
    gtmEvent: 'signature_offer_viewed',
    metaEvent: 'SignatureOfferViewed',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  offer_details_opened: {
    gtmEvent: 'offer_details_opened',
    metaEvent: 'OfferDetailsOpened',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  photography_inquiry_submitted: {
    gtmEvent: 'photography_inquiry_submitted',
    metaEvent: 'Lead',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  wedding_package_inquiry_submitted: {
    gtmEvent: 'wedding_package_inquiry_submitted',
    metaEvent: 'Lead',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  decor_inquiry_submitted: {
    gtmEvent: 'decor_inquiry_submitted',
    metaEvent: 'Lead',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  honeymoon_inquiry_submitted: {
    gtmEvent: 'honeymoon_inquiry_submitted',
    metaEvent: 'Lead',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  emi_inquiry_submitted: {
    gtmEvent: 'emi_inquiry_submitted',
    metaEvent: 'Lead',
    metaDispatchType: 'track',
    attachAttribution: true,
  },
  // Guest Intelligence 2.0
  guest_intelligence_opened: {
    gtmEvent: 'guest_intelligence_opened',
    metaEvent: 'GuestIntelligenceOpened',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  guest_list_created: {
    gtmEvent: 'guest_list_created',
    metaEvent: 'GuestListCreated',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  guest_import_completed: {
    gtmEvent: 'guest_import_completed',
    metaEvent: 'GuestImportCompleted',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  invitation_link_generated: {
    gtmEvent: 'invitation_link_generated',
    metaEvent: 'InvitationLinkGenerated',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  rsvp_management_opened: {
    gtmEvent: 'rsvp_management_opened',
    metaEvent: 'RSVPManagementOpened',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  catering_plan_created: {
    gtmEvent: 'catering_plan_created',
    metaEvent: 'CateringPlanCreated',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  seating_plan_created: {
    gtmEvent: 'seating_plan_created',
    metaEvent: 'SeatingPlanCreated',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  accommodation_plan_created: {
    gtmEvent: 'accommodation_plan_created',
    metaEvent: 'AccommodationPlanCreated',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  transport_plan_created: {
    gtmEvent: 'transport_plan_created',
    metaEvent: 'TransportPlanCreated',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  checkin_module_enabled: {
    gtmEvent: 'checkin_module_enabled',
    metaEvent: 'CheckInModuleEnabled',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  budget_plan_created: {
    gtmEvent: 'budget_plan_created',
    metaEvent: 'BudgetPlanCreated',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  report_exported: {
    gtmEvent: 'report_exported',
    metaEvent: 'ReportExported',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
  aura_insight_requested: {
    gtmEvent: 'aura_insight_requested',
    metaEvent: 'AuraInsightRequested',
    metaDispatchType: 'trackCustom',
    attachAttribution: false,
  },
};

export type StoredAttribution = Partial<Record<AttributionKey, string>> & {
  landing_path?: string;
  captured_at?: string;
};

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const LONG_PHONE_PATTERN = /(?:\+?\d[\d\s\-()]{8,}\d)/;
const SAFE_ATTRIBUTION_VALUE_RE = /^[a-zA-Z0-9._:/+\- ]{1,128}$/;

function looksLikePiiString(val: string): boolean {
  if (EMAIL_PATTERN.test(val)) return true;
  if (LONG_PHONE_PATTERN.test(val)) return true;
  return false;
}

/**
 * Recursively strips PII keys, email/phone patterns, undefined values, and oversized strings.
 */
export function sanitizePayload(input?: Record<string, unknown>): Record<string, unknown> {
  if (!input || typeof input !== 'object') return {};
  const result: Record<string, unknown> = {};

  for (const [rawKey, rawVal] of Object.entries(input)) {
    if (rawVal === undefined || rawVal === null) continue;
    const normalizedKey = rawKey.toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (BLOCKED_PII_KEYS.has(normalizedKey)) continue;

    if (typeof rawVal === 'string') {
      const trimmed = rawVal.trim();
      if (!trimmed || looksLikePiiString(trimmed)) continue;
      result[rawKey] = trimmed.length > 160 ? trimmed.slice(0, 160) : trimmed;
    } else if (typeof rawVal === 'number') {
      if (Number.isFinite(rawVal)) {
        result[rawKey] = rawVal;
      }
    } else if (typeof rawVal === 'boolean') {
      result[rawKey] = rawVal;
    } else if (Array.isArray(rawVal)) {
      const cleanedArray = rawVal
        .slice(0, 12)
        .filter((item) => {
          if (typeof item === 'string') return item.trim().length > 0 && !looksLikePiiString(item);
          return typeof item === 'number' || typeof item === 'boolean';
        })
        .map((item) => (typeof item === 'string' ? item.trim().slice(0, 80) : item));
      if (cleanedArray.length > 0) {
        result[rawKey] = cleanedArray;
      }
    }
  }

  return result;
}

/**
 * Strips sensitive query parameters (tokens, invite codes, passwords, emails, OTPs)
 * from any URL or path string before tracking.
 */
export function sanitizeTrackedUrl(rawUrl?: string): {
  page_path: string;
  page_location: string;
} {
  if (typeof window === 'undefined' && !rawUrl) {
    return { page_path: '/', page_location: '/' };
  }

  try {
    const base =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://starvnt.com';
    const parsed = new URL(rawUrl || window.location.href, base);

    const safeParams = new URLSearchParams();
    for (const [k, v] of parsed.searchParams.entries()) {
      const lower = k.toLowerCase();
      if (SENSITIVE_QUERY_PARAMS.has(lower)) continue;
      if (looksLikePiiString(v)) continue;
      safeParams.append(k, v.slice(0, 128));
    }

    const qs = safeParams.toString();
    const pagePath = `${parsed.pathname}${qs ? `?${qs}` : ''}`;
    const pageLocation = `${parsed.origin}${pagePath}`;
    return { page_path: pagePath, page_location: pageLocation };
  } catch {
    return { page_path: '/', page_location: '/' };
  }
}

/**
 * Extracts and allowlist-validates UTM parameters + fbclid/gclid from a search string.
 */
export function extractAttributionFromSearch(
  search: string,
  pathname?: string,
): StoredAttribution {
  const attribution: StoredAttribution = {};
  if (!search) return attribution;

  try {
    const params = new URLSearchParams(search);
    let foundAny = false;
    for (const key of ALLOWED_ATTRIBUTION_KEYS) {
      const raw = params.get(key)?.trim();
      if (!raw) continue;
      if (looksLikePiiString(raw)) continue;
      if (!SAFE_ATTRIBUTION_VALUE_RE.test(raw)) continue;
      attribution[key] = raw;
      foundAny = true;
    }

    if (foundAny) {
      if (pathname) {
        attribution.landing_path = pathname.slice(0, 120);
      }
      attribution.captured_at = new Date().toISOString();
    }
  } catch {
    // Ignore malformed search strings
  }

  return attribution;
}
