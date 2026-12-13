import { partnerPortalOrigin } from '../../../shared/portalBranding.js';
export const PORTAL_SURFACE = 'CUSTOMER';
// The customer-dev QA deployment hosts the shared quick-auth workbench. Keep
// its test identities on their matching dashboard without changing the live
// customer and vendor portal boundaries.
export const MULTI_SURFACE_TEST_PREVIEW =
  typeof window !== 'undefined' && (window.location.hostname === 'starvnt-core-sp5l.vercel.app' || ['localhost', '127.0.0.1'].includes(window.location.hostname));
const testAuthPath = /^\/(?:auth-test|test-auth|testAuth|auth\/test)$/;
export function activePortalSurface(path = typeof window !== 'undefined' ? window.location.pathname : '/') {
  if (!MULTI_SURFACE_TEST_PREVIEW) return PORTAL_SURFACE;
  if (testAuthPath.test(path)) return null;
  return path === '/vendor' || path.startsWith('/vendor/') ? 'VENDOR' : PORTAL_SURFACE;
}
const configured = () => ({
  CUSTOMER: import.meta.env?.VITE_CUSTOMER_PORTAL_URL,
  VENDOR: import.meta.env?.VITE_VENDOR_PORTAL_URL,
});
export function portalLoginUrl(type, settings = configured()) {
  const label = type === 'VENDOR' ? 'partner' : 'customer';
  const fallback = type === 'VENDOR' ? 'https://partner.starvnt.com' : 'https://starvnt-core.vercel.app';
  try {
    const url = new URL(type === 'VENDOR' ? partnerPortalOrigin(settings[type]) : settings[type] || fallback);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) throw new Error();
    url.pathname = '/login'; url.search = ''; url.hash = '';
    return url.href;
  } catch { return `${fallback}/login`; }
}
export function mismatchError(type) {
  const label = type === 'VENDOR' ? 'partner' : 'customer';
  const error = new Error(`Your account is registered as a ${label}. Please sign in through the ${label} dashboard.`);
  error.data = { error: 'ACCOUNT_TYPE_MISMATCH', accountType: type, message: error.message };
  return error;
}
export const portalPayload = (payload = {}) => ({ ...payload, accountType: PORTAL_SURFACE });
export async function acceptPortalSession(data, api, isCurrent = () => true, expectedSurface = PORTAL_SURFACE) {
  if (!data?.user || !isCurrent()) return null;
  if (expectedSurface && data.user.accountType !== expectedSurface) {
    api.setToken(null);
    throw mismatchError(data.user.accountType);
  }
  if (data.accessToken) api.setToken(data.accessToken);
  return data.user;
}

export function portalNextPath(path, surface = PORTAL_SURFACE) {
  const base = surface === 'VENDOR' ? '/vendor' : '/customer';
  if (typeof path !== 'string' || !path.startsWith('/') || path.includes('\\') || /[\u0000-\u001f]/.test(path)) return base;
  try { const url = new URL(path, 'https://portal.invalid'); return url.origin === 'https://portal.invalid' && (url.pathname === base || url.pathname.startsWith(`${base}/`) || (surface === 'CUSTOMER' && ['/offers', '/offers/'].includes(url.pathname))) ? `${url.pathname}${url.search}${url.hash}` : base; } catch { return base; }
}

export function portalSignupUrl(type, settings = configured()) {
  const url = new URL(portalLoginUrl(type, settings));
  url.pathname = '/signup';
  url.search = `?as=${type === 'VENDOR' ? 'vendor' : 'customer'}`;
  return url.href;
}
