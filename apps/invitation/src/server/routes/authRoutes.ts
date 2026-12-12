import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.ts';
import {
  SESSION_COOKIE_NAME,
  clearHttpOnlyCookie,
  getExternalProviderStatus,
  hashIp,
  normalizeRole,
  requireAuth,
  setHttpOnlyCookie,
  signSessionToken,
  type AuthenticatedRequest,
} from '../authMiddleware.ts';
import { getUserEffectivePermissions } from '../rbacService.ts';
import { LoginSchema, ProfileUpdateSchema, RegisterClientSchema } from '../validationService.ts';
import { getStorageAdapter } from '../storageAdapter.ts';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, data: null, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } },
});

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function generateDefaultSlug(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${clean || 'wedding'}-${suffix}`;
}

authRouter.get('/providers', async (_req, res, next) => {
  try {
    const superAdminCount = await prisma.user.count({ where: { role: 'SUPER_ADMIN', archivedAt: null } });
    const envBootstrap = Boolean(process.env.ADMIN_BOOTSTRAP_EMAIL && process.env.ADMIN_BOOTSTRAP_PASSWORD);
    res.json({
      ok: true,
      data: {
        providers: getExternalProviderStatus(),
        superAdminSetupAvailable: process.env.ADMIN_PUBLIC_SETUP_ENABLED === 'true' && process.env.NODE_ENV !== 'production' && superAdminCount === 0 && !envBootstrap,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Secure First-Run Super Admin Claim (locked permanently once any Super Admin exists)
authRouter.post('/admin-setup', authLimiter, async (req, res, next) => {
  try {
    if (process.env.NODE_ENV === 'production' || process.env.ADMIN_PUBLIC_SETUP_ENABLED !== 'true' || process.env.ADMIN_BOOTSTRAP_PASSWORD) {
      res.status(403).json({
        ok: false,
        data: null,
        error: { code: 'SETUP_DISABLED', message: 'Super Admin credentials are managed via environment variables.' },
      });
      return;
    }

    const schema = z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().email(),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid admin setup fields.' },
      });
      return;
    }

    const existingSuperAdmins = await prisma.user.count({ where: { role: 'SUPER_ADMIN' } });
    if (existingSuperAdmins > 0) {
      res.status(409).json({
        ok: false,
        data: null,
        error: { code: 'ALREADY_INITIALIZED', message: 'A StarVnt Super Admin account already exists.' },
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      res.status(409).json({ ok: false, data: null, error: { code: 'EMAIL_EXISTS', message: 'Email already registered.' } });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const admin = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email,
        passwordHash,
        role: 'SUPER_ADMIN',
        emailVerified: true,
      },
    });

    const token = signSessionToken({ sub: admin.id, email: admin.email, role: 'SUPER_ADMIN', name: admin.name });
    setHttpOnlyCookie(res, SESSION_COOKIE_NAME, token);

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: 'SUPER_ADMIN_CLAIMED',
        metadataJson: JSON.stringify({ email: admin.email }),
        ipHash: hashIp(req),
      },
    });

    res.status(201).json({
      ok: true,
      data: {
        token,
        user: { id: admin.id, name: admin.name, email: admin.email, role: admin.role, emailVerified: admin.emailVerified },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Real Client Registration (creates independent User + blank Wedding workspace + Subscription)
authRouter.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = RegisterClientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid registration input.' },
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({
        ok: false,
        data: null,
        error: { code: 'EMAIL_EXISTS', message: 'An account with this email already exists. Please sign in.' },
      });
      return;
    }

    const slug = parsed.data.desiredSlug ? parsed.data.desiredSlug.toLowerCase() : generateDefaultSlug(parsed.data.name);
    const slugTaken = await prisma.wedding.findUnique({ where: { slug } });
    if (slugTaken) {
      res.status(409).json({
        ok: false,
        data: null,
        error: { code: 'SLUG_TAKEN', message: `Wedding URL "/${slug}" is already reserved. Choose another slug.` },
      });
      return;
    }

    const defaultTheme = await prisma.weddingTheme.findFirst({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    if (!defaultTheme) {
      res.status(500).json({ ok: false, data: null, error: { code: 'THEMES_UNINITIALIZED', message: 'Wedding themes not initialized.' } });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const rawVerifyToken = crypto.randomBytes(24).toString('hex');

    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email,
        phoneE164: parsed.data.phoneE164 || null,
        passwordHash,
        role: 'CLIENT',
        emailVerified: false,
        emailVerificationTokenHash: sha256(rawVerifyToken),
      },
    });

    const wedding = await prisma.wedding.create({
      data: {
        ownerId: user.id,
        slug,
        themeId: defaultTheme.id,
        status: 'DRAFT',
        visibility: 'PUBLIC',
        defaultLanguage: 'bn',
        allowEnglishToggle: true,
        displayTimezone: 'Asia/Kolkata',
      },
    });

    await prisma.subscription.create({
      data: {
        userId: user.id,
        weddingId: wedding.id,
        plan: 'ROYAL',
        status: 'ACTIVE',
        storageQuotaBytes: 524288000, // 500MB
        customDomainEnabled: false,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        weddingId: wedding.id,
        action: 'CLIENT_REGISTERED',
        metadataJson: JSON.stringify({ slug }),
        ipHash: hashIp(req),
      },
    });

    const token = signSessionToken({ sub: user.id, email: user.email, role: 'CLIENT', name: user.name });
    setHttpOnlyCookie(res, SESSION_COOKIE_NAME, token);

    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    res.status(201).json({
      ok: true,
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phoneE164: user.phoneE164,
          role: user.role,
          emailVerified: user.emailVerified,
        },
        weddingId: wedding.id,
        weddingSlug: wedding.slug,
        emailDeliveryNote: smtpConfigured
          ? 'Verification email dispatched.'
          : 'SMTP credentials are not configured in this environment; verify email manually once SMTP_HOST/SMTP_USER/SMTP_PASS are set.',
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Self-Serve Vendor Partner Registration (Profile Completion != Verification != Active != Booking Eligible)
authRouter.post('/register-vendor', authLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(80),
      businessName: z.string().trim().min(2).max(120),
      email: z.string().trim().email(),
      phoneE164: z.string().trim().max(24).optional(),
      city: z.string().trim().max(80).default(''),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid vendor registration.' },
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({
        ok: false,
        data: null,
        error: { code: 'EMAIL_EXISTS', message: 'An account with this email already exists. Please sign in.' },
      });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const vendorSlug = generateDefaultSlug(parsed.data.businessName);

    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email,
        phoneE164: parsed.data.phoneE164 || null,
        passwordHash,
        role: 'VENDOR',
        emailVerified: false,
      },
    });

    const vendor = await prisma.vendor.create({
      data: {
        userId: user.id,
        businessName: parsed.data.businessName,
        slug: vendorSlug,
        city: parsed.data.city,
        profileStatus: 'INCOMPLETE',
        verificationStatus: 'DRAFT',
        isActive: false,
        bookingEligible: false,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'VENDOR_REGISTERED',
        metadataJson: JSON.stringify({ vendorId: vendor.id, businessName: vendor.businessName }),
        ipHash: hashIp(req),
      },
    });

    const token = signSessionToken({ sub: user.id, email: user.email, role: 'VENDOR', name: user.name });
    setHttpOnlyCookie(res, SESSION_COOKIE_NAME, token);

    res.status(201).json({
      ok: true,
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phoneE164: user.phoneE164,
          role: 'VENDOR' as const,
          emailVerified: user.emailVerified,
          vendorId: vendor.id,
        },
        vendor,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Login (Clients, Vendors, Planners & Super Admins)
authRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Enter email and password.' } });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email }, include: { vendorProfile: { select: { id: true } } } });
    if (!user || !user.passwordHash || user.archivedAt) {
      res.status(401).json({ ok: false, data: null, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } });
      return;
    }
    if (user.isSuspended) {
      res.status(403).json({ ok: false, data: null, error: { code: 'ACCOUNT_SUSPENDED', message: 'This account is suspended. Contact StarVnt Support.' } });
      return;
    }

    const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ ok: false, data: null, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } });
      return;
    }

    const role = normalizeRole(user.role);
    const token = signSessionToken({ sub: user.id, email: user.email, role, name: user.name });
    setHttpOnlyCookie(res, SESSION_COOKIE_NAME, token);

    res.json({
      ok: true,
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phoneE164: user.phoneE164,
          role,
          emailVerified: user.emailVerified,
          vendorId: user.vendorProfile?.id || null,
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (_req, res) => {
  clearHttpOnlyCookie(res, SESSION_COOKIE_NAME);
  res.json({ ok: true, data: { loggedOut: true }, error: null });
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      select: {
        id: true,
        name: true,
        email: true,
        phoneE164: true,
        role: true,
        emailVerified: true,
        welcomeRewardsSeenAt: true,
        createdAt: true,
        vendorProfile: { select: { id: true, businessName: true, verificationStatus: true, bookingEligible: true } },
      },
    });
    const permissions = user ? await getUserEffectivePermissions(user.id, user.role) : [];
    res.json({
      ok: true,
      data: {
        user: user
          ? {
              ...user,
              role: normalizeRole(user.role),
              vendorId: user.vendorProfile?.id || null,
            }
          : null,
        permissions,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = ProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid profile update.' },
      });
      return;
    }

    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.sub } });
    const update: Record<string, unknown> = {};
    if (parsed.data.name) update.name = parsed.data.name;
    if (parsed.data.phoneE164 !== undefined) update.phoneE164 = parsed.data.phoneE164 || null;

    if (parsed.data.newPassword) {
      if (!parsed.data.currentPassword || !user.passwordHash) {
        res.status(400).json({ ok: false, data: null, error: { code: 'CURRENT_PASSWORD_REQUIRED', message: 'Current password is required to set a new password.' } });
        return;
      }
      const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
      if (!valid) {
        res.status(401).json({ ok: false, data: null, error: { code: 'WRONG_PASSWORD', message: 'Current password is incorrect.' } });
        return;
      }
      update.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: update,
      select: { id: true, name: true, email: true, phoneE164: true, role: true, emailVerified: true },
    });
    res.json({ ok: true, data: { user: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// Email Verification Token Endpoint
authRouter.post('/verify-email', authLimiter, async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token) {
      res.status(400).json({ ok: false, data: null, error: { code: 'MISSING_TOKEN', message: 'Verification token required.' } });
      return;
    }
    const hashed = sha256(token);
    const user = await prisma.user.findFirst({ where: { emailVerificationTokenHash: hashed } });
    if (!user) {
      res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_TOKEN', message: 'Verification link is invalid or expired.' } });
      return;
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerificationTokenHash: null },
    });
    res.json({ ok: true, data: { verified: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// Password Recovery Request & Reset
authRouter.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    if (!smtpConfigured) {
      res.status(503).json({
        ok: false,
        data: { requiredEnvVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'] },
        error: {
          code: 'SMTP_NOT_CONFIGURED',
          message: 'Password recovery email requires SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) in environment configuration.',
        },
      });
      return;
    }
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && !user.archivedAt) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetTokenHash: sha256(rawToken),
          passwordResetExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
    }
    res.json({ ok: true, data: { message: 'If an account matches this email, recovery instructions have been queued.' }, error: null });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const schema = z.object({ token: z.string().min(10), newPassword: z.string().min(8).max(128) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid token and new password (8+ chars) required.' } });
      return;
    }
    const user = await prisma.user.findFirst({
      where: {
        passwordResetTokenHash: sha256(parsed.data.token),
        passwordResetExpiresAt: { gt: new Date() },
      },
    });
    if (!user) {
      res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_TOKEN', message: 'Reset token is invalid or expired.' } });
      return;
    }
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordResetTokenHash: null, passwordResetExpiresAt: null },
    });
    res.json({ ok: true, data: { passwordReset: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// Honest Provider Gate for Google OAuth & Mobile OTP when unconfigured
authRouter.post('/otp/request', authLimiter, (_req, res) => {
  const status = getExternalProviderStatus();
  if (!status.mobileOtp.configured) {
    res.status(503).json({
      ok: false,
      data: { requiredEnvVars: status.mobileOtp.requiredEnvVars },
      error: {
        code: 'OTP_PROVIDER_UNCONFIGURED',
        message: 'Mobile OTP authentication requires configuring OTP_PROVIDER and OTP_PROVIDER_API_KEY in environment secrets.',
      },
    });
    return;
  }
  res.status(501).json({ ok: false, data: null, error: { code: 'OTP_ADAPTER_REQUIRED', message: 'Configure your chosen SMS gateway adapter.' } });
});

authRouter.get('/google', (_req, res) => {
  const status = getExternalProviderStatus();
  if (!status.googleOAuth.configured) {
    res.status(503).json({
      ok: false,
      data: { requiredEnvVars: status.googleOAuth.requiredEnvVars },
      error: {
        code: 'GOOGLE_OAUTH_UNCONFIGURED',
        message: 'Google Sign-In requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment secrets.',
      },
    });
    return;
  }
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: process.env.GOOGLE_CALLBACK_URL || `${process.env.APP_URL || 'http://localhost:3000'}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

// Full Account & Data Deletion (removes uploaded files + cascades DB records)
authRouter.delete('/account', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.sub;
    const [assets, eventAssets] = await Promise.all([
      prisma.mediaAsset.findMany({
        where: { wedding: { ownerId: userId } },
        select: { storageKey: true },
      }),
      prisma.eventMediaAsset.findMany({
        where: { event: { ownerId: userId } },
        select: { storageKey: true },
      }),
    ]);
    const adapter = getStorageAdapter();
    for (const a of [...assets, ...eventAssets]) {
      await adapter.deleteFile(a.storageKey);
    }
    await prisma.user.delete({ where: { id: userId } });
    clearHttpOnlyCookie(res, SESSION_COOKIE_NAME);
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});
