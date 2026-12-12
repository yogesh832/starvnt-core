/**
 * Centralized tracking configuration for StarVnt Entertainment.
 * Holds exact verified container/pixel IDs, execution mode guard to prevent
 * duplicate Meta Pixel firing, and privacy/attribution allowlists.
 */

interface SafeImportMetaEnv {
  DEV?: boolean;
  MODE?: string;
  VITE_META_PIXEL_ID?: string;
  VITE_GTM_CONTAINER_ID?: string;
  VITE_META_PIXEL_MANAGED_BY_GTM?: string;
  VITE_ANALYTICS_DEBUG?: string;
}

function readEnv(): SafeImportMetaEnv {
  try {
    const meta = import.meta as unknown as { env?: SafeImportMetaEnv };
    return meta?.env ?? {};
  } catch {
    return {};
  }
}

export interface AnalyticsConfig {
  brandName: string;
  metaPixelId: string;
  gtmContainerId: string;
  /**
   * Duplicate Tracking Protection:
   * - false (default): Meta Pixel runs directly via fbq(), while GTM receives structured dataLayer events.
   * - true: If Meta Pixel tags are activated inside GTM, direct fbq() loading & dispatch are skipped
   *   automatically so Meta events never double-fire.
   */
  metaPixelManagedByGtm: boolean;
  consentStorageKey: string;
  attributionStorageKey: string;
  debugEnabled: boolean;
}

export const DEFAULT_META_PIXEL_ID = '1694475908953355';
export const DEFAULT_GTM_CONTAINER_ID = 'GTM-PWG3DN52';
export const BRAND_NAME = 'StarVnt Entertainment';

export const ALLOWED_ATTRIBUTION_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'fbclid',
  'gclid',
] as const;

export type AttributionKey = (typeof ALLOWED_ATTRIBUTION_KEYS)[number];

/**
 * Query parameters that must ALWAYS be stripped from tracked page URLs/paths
 * before dispatching to Meta Pixel or Google Tag Manager.
 */
export const SENSITIVE_QUERY_PARAMS = new Set([
  'token',
  'invite',
  'invite_token',
  'invitetoken',
  'password',
  'pass',
  'email',
  'phone',
  'mobile',
  'otp',
  'code',
  'reset',
  'secret',
  'auth',
  'access_token',
  'refresh_token',
  'session',
  'guest',
  'guest_name',
  'name',
  'checkin',
  'checkintoken',
]);

/**
 * Payload keys that could contain PII or private invitation data and must never
 * be transmitted to third-party marketing/analytics platforms.
 */
export const BLOCKED_PII_KEYS = new Set([
  'email',
  'phone',
  'mobile',
  'telephone',
  'password',
  'otp',
  'token',
  'secret',
  'authorization',
  'cookie',
  'guestname',
  'guest_name',
  'hostname',
  'host_name',
  'fullname',
  'full_name',
  'username',
  'user_name',
  'name',
  'address',
  'venueaddress',
  'venue_address',
  'message',
  'wish',
  'brief',
  'notes',
  'invitationtext',
  'invitation_text',
  'storybody',
  'story_body',
  'welcomemessage',
  'welcome_message',
  'checkintoken',
  'check_in_token',
  'rsvpmessage',
]);

let runtimeOverrides: Partial<AnalyticsConfig> = {};

function detectQueryDebugFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('analytics_debug') === '1' || params.get('analytics_debug') === 'true';
  } catch {
    return false;
  }
}

export function getAnalyticsConfig(): AnalyticsConfig {
  const env = readEnv();
  const isDev = Boolean(env.DEV || env.MODE === 'development');
  const metaManaged =
    String(env.VITE_META_PIXEL_MANAGED_BY_GTM ?? 'false').toLowerCase() === 'true';
  const envDebug = String(env.VITE_ANALYTICS_DEBUG ?? '').toLowerCase() === 'true';

  return {
    brandName: BRAND_NAME,
    metaPixelId: env.VITE_META_PIXEL_ID?.trim() || DEFAULT_META_PIXEL_ID,
    gtmContainerId: env.VITE_GTM_CONTAINER_ID?.trim() || DEFAULT_GTM_CONTAINER_ID,
    metaPixelManagedByGtm: metaManaged,
    consentStorageKey: 'starvnt_consent_v1',
    attributionStorageKey: 'starvnt_attribution_v1',
    debugEnabled: isDev || envDebug || detectQueryDebugFlag(),
    ...runtimeOverrides,
  };
}

export function setAnalyticsConfigOverride(overrides: Partial<AnalyticsConfig>): void {
  runtimeOverrides = { ...runtimeOverrides, ...overrides };
}

export function resetAnalyticsConfigOverride(): void {
  runtimeOverrides = {};
}