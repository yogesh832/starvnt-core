import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { prisma } from './db.ts';

if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('A persistent JWT_SECRET of at least 32 characters is required in production.');
}

const RUNTIME_JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export const SESSION_COOKIE_NAME = 'starvnt_wedding_session';
export const GUEST_UNLOCK_COOKIE_PREFIX = 'starvnt_unlock_';

export type PlatformRole = 'CLIENT' | 'VENDOR' | 'PLANNER' | 'SUPER_ADMIN';

export function normalizeRole(raw: string | undefined | null): PlatformRole {
  if (raw === 'SUPER_ADMIN' || raw === 'VENDOR' || raw === 'PLANNER') return raw;
  return 'CLIENT';
}

export interface SessionTokenPayload {
  sub: string;
  email: string;
  role: PlatformRole;
  name: string;
}

export interface AuthenticatedRequest extends Request {
  user?: SessionTokenPayload;
  authSource?: 'bearer' | 'cookie';
}

export function signSessionToken(payload: SessionTokenPayload): string {
  return jwt.sign(payload, RUNTIME_JWT_SECRET, {
    expiresIn: '24h',
    issuer: 'starvnt-wedding-storybook',
  });
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  try {
    const decoded = jwt.verify(token, RUNTIME_JWT_SECRET, {
      issuer: 'starvnt-wedding-storybook',
    }) as SessionTokenPayload;
    if (!decoded?.sub || !decoded?.email) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function signWeddingUnlockToken(weddingId: string): string {
  return jwt.sign({ weddingId, scope: 'wedding_unlock' }, RUNTIME_JWT_SECRET, {
    expiresIn: '6h',
    issuer: 'starvnt-wedding-storybook',
  });
}

export function verifyWeddingUnlockToken(token: string, expectedWeddingId: string): boolean {
  try {
    const decoded = jwt.verify(token, RUNTIME_JWT_SECRET, {
      issuer: 'starvnt-wedding-storybook',
    }) as { weddingId?: string; scope?: string };
    return decoded?.scope === 'wedding_unlock' && decoded?.weddingId === expectedWeddingId;
  } catch {
    return false;
  }
}

export function signPassTokenPayload(eventId: string, registrationId: string, nonce: string): string {
  const payload = `${eventId}:${registrationId}:${nonce}`;
  const sig = crypto.createHmac('sha256', RUNTIME_JWT_SECRET).update(payload).digest('hex').slice(0, 20);
  return `SVP-${nonce.slice(0, 8).toUpperCase()}-${sig.toUpperCase()}`;
}

export function setHttpOnlyCookie(res: Response, name: string, value: string, maxAgeSec = 86400): void {
  const isHttps = process.env.NODE_ENV === 'production' || Boolean(process.env.APP_URL?.startsWith('https://'));
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', `Max-Age=${maxAgeSec}`];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  const existing = res.getHeader('Set-Cookie');
  const cookieStr = parts.join('; ');
  if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else if (typeof existing === 'string') {
    res.setHeader('Set-Cookie', [existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', cookieStr);
  }
}

export function clearHttpOnlyCookie(res: Response, name: string): void {
  setHttpOnlyCookie(res, name, '', 0);
}

function verifyCookieCsrf(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest' || req.headers['x-starvnt-csrf'] === '1') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

export async function optionalAuth(req: AuthenticatedRequest): Promise<SessionTokenPayload | null> {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies && typeof req.cookies[SESSION_COOKIE_NAME] === 'string') {
    token = req.cookies[SESSION_COOKIE_NAME];
  }
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const dbUser = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!dbUser || dbUser.isSuspended || dbUser.archivedAt) return null;
  return {
    sub: dbUser.id,
    email: dbUser.email,
    role: normalizeRole(dbUser.role),
    name: dbUser.name,
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let source: 'bearer' | 'cookie' = 'bearer';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
    source = 'bearer';
  } else if (req.cookies && typeof req.cookies[SESSION_COOKIE_NAME] === 'string') {
    token = req.cookies[SESSION_COOKIE_NAME];
    source = 'cookie';
  }

  if (!token) {
    res.status(401).json({ ok: false, data: null, error: { code: 'UNAUTHORIZED', message: 'Please sign in to continue.' } });
    return;
  }

  if (source === 'cookie' && !verifyCookieCsrf(req)) {
    res.status(403).json({ ok: false, data: null, error: { code: 'CSRF_BLOCKED', message: 'Cross-site request blocked.' } });
    return;
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ ok: false, data: null, error: { code: 'INVALID_SESSION', message: 'Session expired. Please sign in again.' } });
    return;
  }

  const dbUser = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!dbUser || dbUser.archivedAt) {
    res.status(401).json({ ok: false, data: null, error: { code: 'ACCOUNT_NOT_FOUND', message: 'Account no longer active.' } });
    return;
  }
  if (dbUser.isSuspended) {
    res.status(403).json({ ok: false, data: null, error: { code: 'ACCOUNT_SUSPENDED', message: 'Your account has been suspended by StarVnt Support.' } });
    return;
  }

  req.user = {
    sub: dbUser.id,
    email: dbUser.email,
    role: normalizeRole(dbUser.role),
    name: dbUser.name,
  };
  req.authSource = source;
  next();
}

export function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'SUPER_ADMIN') {
    res.status(403).json({
      ok: false,
      data: null,
      error: { code: 'FORBIDDEN', message: 'StarVnt Super Admin authorization required.' },
    });
    return;
  }
  next();
}

export function requireVendorOrAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || (req.user.role !== 'VENDOR' && req.user.role !== 'SUPER_ADMIN')) {
    res.status(403).json({
      ok: false,
      data: null,
      error: { code: 'FORBIDDEN', message: 'Vendor Partner authorization required.' },
    });
    return;
  }
  next();
}

export function hashIp(req: Request): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return crypto.createHash('sha256').update(`${RUNTIME_JWT_SECRET.slice(0, 16)}:${ip}`).digest('hex').slice(0, 24);
}

export function getExternalProviderStatus() {
  return {
    googleOAuth: {
      configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      requiredEnvVars: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_CALLBACK_URL'],
    },
    mobileOtp: {
      configured: Boolean(process.env.OTP_PROVIDER && process.env.OTP_PROVIDER_API_KEY),
      requiredEnvVars: ['OTP_PROVIDER', 'OTP_PROVIDER_API_KEY', 'OTP_SENDER_ID'],
    },
    smtpEmail: {
      configured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
      requiredEnvVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'],
    },
    whatsappBusiness: {
      configured: Boolean(process.env.WHATSAPP_BUSINESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      requiredEnvVars: ['WHATSAPP_BUSINESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    },
    paymentGateway: {
      provider: process.env.PAYMENT_PROVIDER || 'OFFLINE_BANK_AND_WEBHOOK',
      webhookSecretConfigured: Boolean(process.env.PAYMENT_WEBHOOK_SECRET),
      gatewayKeysConfigured: Boolean(process.env.PAYMENT_API_KEY && process.env.PAYMENT_API_SECRET),
      requiredEnvVars: ['PAYMENT_PROVIDER', 'PAYMENT_API_KEY', 'PAYMENT_API_SECRET', 'PAYMENT_WEBHOOK_SECRET'],
    },
    objectStorage: {
      activeAdapter: (process.env.STORAGE_ADAPTER || 'local').toLowerCase(),
      cloudinaryConfigured: Boolean(
        process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
      ),
      s3Configured: Boolean(process.env.AWS_S3_BUCKET && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY),
    },
  };
}
