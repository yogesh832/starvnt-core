/** Public Partner branding; persisted VENDOR role and /vendor routes stay compatible. */
export const PARTNER_PORTAL_ORIGIN = 'https://partner.starvnt.com';
export const isLegacyPartnerHost = host => /^vendors?\.starvnt\.com$/i.test(host);
export function partnerPortalOrigin(value = PARTNER_PORTAL_ORIGIN) {
  try {
    const url = new URL(value || PARTNER_PORTAL_ORIGIN);
    if (isLegacyPartnerHost(url.hostname)) return PARTNER_PORTAL_ORIGIN;
    if (url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) return PARTNER_PORTAL_ORIGIN;
    return url.origin;
  } catch { return PARTNER_PORTAL_ORIGIN; }
}
