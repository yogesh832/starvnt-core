import crypto from 'node:crypto';
import QRCode from 'qrcode';

const FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

function getCouponSigningKey(): string {
  return process.env.JWT_SECRET?.trim() || FALLBACK_KEY;
}

/**
 * Generates an unpredictable, human-readable STARVNT Lucky Coupon reference.
 * Example: SV-LC-9F4K2M8P
 */
export function generateClaimReference(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `SV-LC-${suffix}`;
}

/**
 * Signs a private redemption QR payload using HMAC-SHA256.
 * Encodes ONLY opaque claimReference + campaignKey + nonce + signature (zero PII, passwords, or JWTs).
 */
export function signCouponQrPayload(params: {
  claimReference: string;
  campaignKey: string;
}): { qrPayloadSigned: string; qrTokenHash: string } {
  const nonce = crypto.randomBytes(8).toString('hex');
  const body = `SVLC1|${params.campaignKey}|${params.claimReference}|${nonce}`;
  const sig = crypto
    .createHmac('sha256', getCouponSigningKey())
    .update(body)
    .digest('base64url')
    .slice(0, 24);
  const qrPayloadSigned = `${body}|${sig}`;
  const qrTokenHash = crypto.createHash('sha256').update(qrPayloadSigned).digest('hex');
  return { qrPayloadSigned, qrTokenHash };
}

export function verifyCouponQrPayload(payload: string): {
  valid: boolean;
  campaignKey?: string;
  claimReference?: string;
} {
  const trimmed = String(payload || '').trim();
  const parts = trimmed.split('|');
  if (parts.length !== 5 || parts[0] !== 'SVLC1') {
    return { valid: false };
  }
  const [, campaignKey, claimReference, nonce, providedSig] = parts;
  if (!campaignKey || !claimReference || !nonce || !providedSig) {
    return { valid: false };
  }
  const body = `SVLC1|${campaignKey}|${claimReference}|${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', getCouponSigningKey())
    .update(body)
    .digest('base64url')
    .slice(0, 24);

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false };
  }

  return { valid: true, campaignKey, claimReference };
}

export async function generateCouponQrSvg(signedPayload: string): Promise<string> {
  return QRCode.toString(signedPayload, {
    type: 'svg',
    margin: 2,
    width: 240,
    color: {
      dark: '#0A0A0F',
      light: '#FAF6EE',
    },
  });
}

/**
 * Neutralizes spreadsheet formula injection (CSV cells starting with =, +, -, @, tab, CR, or leading spaces before them).
 */
export function escapeSafeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[\t\r ]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Normalizes a user-entered coupon code by trimming accidental whitespace and uppercasing
 * while preserving signed QR payloads cleanly.
 */
export function normalizeCouponCodeInput(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (trimmed.startsWith('SVLC1|')) return trimmed;
  return trimmed.toUpperCase();
}

/**
 * Keyed HMAC-SHA256 digest for private coupon code lookup (never log raw coupon codes).
 */
export function hashCouponCode(rawCode: string): string {
  const normalized = normalizeCouponCodeInput(rawCode);
  return crypto
    .createHmac('sha256', getCouponSigningKey())
    .update(`coupon-code:${normalized}`)
    .digest('hex');
}

/**
 * Masks a coupon code for safe display in wallets, audit logs, and admin listings.
 * Example: SV-9K4M-2P7R -> SV-****-2P7R
 */
export function maskCouponCode(rawCode: string): string {
  const normalized = normalizeCouponCodeInput(rawCode);
  if (normalized.length <= 6) {
    return `${normalized.slice(0, 2)}****`;
  }
  const prefix = normalized.slice(0, Math.min(3, normalized.length));
  const suffix = normalized.slice(-4);
  return `${prefix}****${suffix}`;
}

/**
 * Generates a high-entropy, non-sequential STARVNT authorized coupon code.
 * Example: SV-9K4M-2P7R-8X3C
 */
export function generateAuthorizedCouponCode(prefix = 'SV'): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'SV';
  const bytes = crypto.randomBytes(12);
  let chars = '';
  for (let i = 0; i < bytes.length; i += 1) {
    chars += alphabet[bytes[i] % alphabet.length];
  }
  return `${cleanPrefix}-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/**
 * Generates an unpredictable opaque guest invitation token for /i/:slug/g/:guestToken
 */
export function generateGuestInviteToken(): string {
  return crypto.randomBytes(18).toString('base64url');
}

export function generateGuestPassReference(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `SV-GP-${suffix}`;
}

/**
 * Signs a GuestPass QR payload using HMAC-SHA256.
 * Encodes ONLY opaque eventId + passReference + nonce + signature (zero guest PII or JWTs).
 */
export function signGuestPassQrPayload(params: {
  eventId: string;
  passReference: string;
}): { qrPayloadSigned: string; tokenHash: string } {
  const nonce = crypto.randomBytes(8).toString('hex');
  const body = `SVGP1|${params.eventId}|${params.passReference}|${nonce}`;
  const sig = crypto
    .createHmac('sha256', getCouponSigningKey())
    .update(body)
    .digest('base64url')
    .slice(0, 24);
  const qrPayloadSigned = `${body}|${sig}`;
  const tokenHash = crypto.createHash('sha256').update(qrPayloadSigned).digest('hex');
  return { qrPayloadSigned, tokenHash };
}

export function verifyGuestPassQrPayload(payload: string): {
  valid: boolean;
  eventId?: string;
  passReference?: string;
} {
  const trimmed = String(payload || '').trim();
  const parts = trimmed.split('|');
  if (parts.length !== 5 || parts[0] !== 'SVGP1') {
    return { valid: false };
  }
  const [, eventId, passReference, nonce, providedSig] = parts;
  if (!eventId || !passReference || !nonce || !providedSig) {
    return { valid: false };
  }
  const body = `SVGP1|${eventId}|${passReference}|${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', getCouponSigningKey())
    .update(body)
    .digest('base64url')
    .slice(0, 24);

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false };
  }
  return { valid: true, eventId, passReference };
}

