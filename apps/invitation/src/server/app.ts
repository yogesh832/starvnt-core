import { invitationPath, rewriteInvitationHtml } from './basePath.ts';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { prisma } from './db.ts';
import {
  GUEST_UNLOCK_COOKIE_PREFIX,
  optionalAuth,
  verifyWeddingUnlockToken,
  type AuthenticatedRequest,
} from './authMiddleware.ts';
import { authRouter } from './routes/authRoutes.ts';
import { studioRouter, resolveBaseUrl } from './routes/studioRoutes.ts';
import { publicRouter } from './routes/publicRoutes.ts';
import { adminRouter } from './routes/adminRoutes.ts';
import { adminEnterpriseRouter } from './routes/adminEnterpriseRoutes.ts';
import { adminSeoGeoRouter } from './routes/adminSeoGeoRoutes.ts';
import { seoDiscoveryRouter } from './routes/seoDiscoveryRoutes.ts';
import { v1EventRouter } from './routes/v1EventRoutes.ts';
import { v1PublicRouter } from './routes/v1PublicRoutes.ts';
import { v1CommerceRouter } from './routes/v1CommerceRoutes.ts';
import { v1OperationsAuraRouter } from './routes/v1OperationsAuraRoutes.ts';
import { v1InvitationAuthRouter, v1InvitationPublicRouter } from './routes/v1InvitationRoutes.ts';
import { rewardsRouter } from './routes/rewardsRoutes.ts';
import { adminRewardsRouter } from './routes/adminRewardsRoutes.ts';
import { guestIntelligenceRouter, publicGuestRsvpRouter } from './routes/guestIntelligenceRoutes.ts';
import {
  buildPublicWeddingData,
  renderLiveWeddingSsrHtml,
  renderWeddingPasswordGateHtml,
} from './ssrService.ts';
import {
  buildEventSnapshot,
  renderEventPasswordGateHtml,
} from './eventService.ts';
import {
  renderUniversalEventSsrHtml,
  type PersonalizedGuestContext,
  type PublishedEventSnapshot,
} from './eventSsrService.ts';
import { safeJsonParse } from './validationService.ts';

const RESERVED_PATHS = new Set([
  'e',
  'i',
  'create',
  'templates',
  'my-invitations',
  'profile',
  'campaign',
  'welcome-rewards',
  'rewards',
  'dashboard',
  'api',
  'auth',
  'login',
  'register',
  'register-vendor',
  'studio',
  'admin',
  'vendor',
  'vendors',
  'discover',
  'categories',
  'about',
  'guides',
  'marketplace',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'uploads',
  'assets',
  'src',
  'healthz',
  'favicon.ico',
  'node_modules',
  '@vite',
  '@fs',
  '@id',
  '@react-refresh',
]);

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    const send = res.send.bind(res);
    res.send = (body: unknown) => send(typeof body === 'string' && /^(?:<!doctype|<html)/i.test(body.trimStart()) ? rewriteInvitationHtml(body) : body);
    const setHeader = res.setHeader.bind(res);
    res.setHeader = (name, value) => setHeader(name, name.toLowerCase() === 'location' && typeof value === 'string' ? invitationPath(value) : value);
    next();
  });
  app.get('/deployment.json', (_req, res) => res.json({ product: 'invitation', commit: process.env.DEPLOY_SHA || 'local' }));

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://www.googletagmanager.com',
            'https://connect.facebook.net',
          ],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          mediaSrc: ["'self'", 'blob:', 'https:'],
          connectSrc: [
            "'self'",
            'ws:',
            'wss:',
            'https://www.googletagmanager.com',
            'https://www.google-analytics.com',
            'https://region1.google-analytics.com',
            'https://connect.facebook.net',
            'https://www.facebook.com',
          ],
          frameSrc: ["'self'", 'https://www.googletagmanager.com'],
          frameAncestors: ["'self'", 'https://*.google.com', 'https://*.run.app', 'https://aistudio.google.com'],
        },
      },
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  const allowedOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        if (process.env.APP_URL && origin === process.env.APP_URL) return callback(null, true);
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) || /\.run\.app$/i.test(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/auth/register-vendor', (_req, res, next) => {
    if (process.env.NODE_ENV !== 'production') return next();
    res.status(410).json({ ok: false, data: { portalUrl: 'https://partner.starvnt.com/' }, error: { code: 'USE_PARTNER_PORTAL', message: 'Please register your business through the STARVNT Partner portal.' } });
  });

  // Ticket sales/scanning remain deferred to Phase 2; ordinary invitation RSVP stays enabled.
  app.use((req, res, next) => {
    const ticketRoute = /^\/api\/v1\/events\/[^/]+\/(?:tickets|check-in)(?:\/|$)/.test(req.path);
    if (ticketRoute || req.body?.ticketingEnabled === true || req.body?.ticketTypeId) {
      res.status(404).json({ ok: false, data: null, error: { code: 'FEATURE_DEFERRED', message: 'Event ticketing is not available in this release.' } });
      return;
    }
    next();
  });
  app.get(['/vendor', '/register-vendor'], (_req, res) => res.redirect(308, 'https://partner.starvnt.com/'));


  const publicViewLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/healthz', async (_req, res) => {
    try {
      await prisma.$runCommandRaw({ ping: 1 });
      await prisma.user.count();
      res.json({
        ok: true,
        data: { status: 'healthy', db: 'connected', schema: 'ready', uptimeSec: Math.round(process.uptime()) },
        error: null,
      });
    } catch {
      res.status(503).json({
        ok: false,
        data: { status: 'degraded', db: 'disconnected' },
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable.' },
      });
    }
  });

  // Private & Public Media Serving with Multi-Tenant Access Control & Path Traversal Confinement
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  app.get('/api/media/:storageKey', async (req: AuthenticatedRequest, res) => {
    const key = path.basename(String(req.params.storageKey || ''));
    if (!/^[a-zA-Z0-9._-]+$/.test(key)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_KEY', message: 'Invalid media key.' } });
    }

    const [legacyAsset, eventAsset] = await Promise.all([
      prisma.mediaAsset.findFirst({
        where: { storageKey: key },
        include: { wedding: { select: { id: true, ownerId: true, status: true, visibility: true } } },
      }),
      prisma.eventMediaAsset.findFirst({
        where: { storageKey: key },
        include: { event: { select: { id: true, ownerId: true, status: true, visibility: true } } },
      }),
    ]);

    if (!legacyAsset && !eventAsset) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Media not found.' } });
    }

    const user = await optionalAuth(req);
    const mimeType = legacyAsset ? legacyAsset.mimeType : eventAsset!.mimeType;
    const isPrivate = legacyAsset ? legacyAsset.isPrivate : eventAsset!.isPrivate;

    if (legacyAsset) {
      const isOwnerOrAdmin = Boolean(user && (user.role === 'SUPER_ADMIN' || user.sub === legacyAsset.wedding.ownerId));
      if (!isOwnerOrAdmin) {
        if (legacyAsset.isPrivate || legacyAsset.wedding.status !== 'PUBLISHED' || legacyAsset.wedding.visibility === 'PRIVATE') {
          return void res.status(403).json({ ok: false, data: null, error: { code: 'PRIVATE_MEDIA', message: 'Access restricted.' } });
        }
        if (legacyAsset.wedding.visibility === 'PASSWORD_PROTECTED') {
          const unlockCookie = req.cookies?.[`${GUEST_UNLOCK_COOKIE_PREFIX}${legacyAsset.wedding.id}`];
          if (!unlockCookie || !verifyWeddingUnlockToken(unlockCookie, legacyAsset.wedding.id)) {
            return void res.status(403).json({ ok: false, data: null, error: { code: 'WEDDING_LOCKED', message: 'Password required.' } });
          }
        }
      }
    } else if (eventAsset) {
      const isOwnerOrAdmin = Boolean(user && (user.role === 'SUPER_ADMIN' || user.sub === eventAsset.event.ownerId));
      if (!isOwnerOrAdmin) {
        if (eventAsset.isPrivate || eventAsset.event.status !== 'PUBLISHED' || eventAsset.event.visibility === 'PRIVATE') {
          return void res.status(403).json({ ok: false, data: null, error: { code: 'PRIVATE_MEDIA', message: 'Access restricted.' } });
        }
        if (eventAsset.event.visibility === 'PASSWORD_PROTECTED') {
          const unlockCookie = req.cookies?.[`${GUEST_UNLOCK_COOKIE_PREFIX}ev_${eventAsset.event.id}`];
          if (!unlockCookie || !verifyWeddingUnlockToken(unlockCookie, `ev_${eventAsset.event.id}`)) {
            return void res.status(403).json({ ok: false, data: null, error: { code: 'EVENT_LOCKED', message: 'Password required.' } });
          }
        }
      }
    }

    const resolved = path.resolve(uploadsDir, key);
    if (!resolved.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolved)) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'FILE_MISSING', message: 'File missing.' } });
    }
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', isPrivate ? 'private, no-store' : 'public, max-age=86400');
    res.sendFile(resolved);
  });

  // Public SEO, GEO, Discovery & Machine-Readable Endpoints (mounted before authenticated /api/v1 and /:slug SSR)
  app.use(seoDiscoveryRouter);

  // API Routers
  app.use('/api/auth', authRouter);
  app.use('/api/studio', studioRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/admin', adminEnterpriseRouter);
  app.use('/api/admin', adminSeoGeoRouter);
  app.use('/api/admin/rewards', adminRewardsRouter);
  app.use('/api/rewards', rewardsRouter);
  app.use('/api/events', guestIntelligenceRouter);
  app.use('/api/public/rsvp', publicGuestRsvpRouter);
  app.use('/api/v1/public', v1PublicRouter);
  app.use('/api/v1', v1InvitationPublicRouter);
  app.use('/api/v1', v1InvitationAuthRouter);
  app.use('/api/v1', v1CommerceRouter);
  app.use('/api/v1', v1EventRouter);
  app.use('/api/v1', v1OperationsAuraRouter);

  // Live Published Universal STARVNT INVITE (/i/:slug) & EventVerse AI (/e/:slug) Localized SSR Routes
  const renderEventSsrHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const slug = String(req.params.slug || '').toLowerCase();
    const explicitLocale = req.params.locale ? String(req.params.locale).trim() : '';
    if (!slug) return next();

    try {
      const event = await prisma.event.findFirst({
        where: { slug, archivedAt: null },
        include: {
          guestMessages: { where: { status: 'APPROVED' }, orderBy: { createdAt: 'desc' }, take: 50 },
        },
      });
      if (!event) {
        // Check 301 permanent slug redirect table so renamed invitations never 404
        const redirect = await prisma.eventSlugRedirect.findUnique({
          where: { oldSlug: slug },
          include: { event: { select: { slug: true, status: true, archivedAt: true } } },
        });
        if (redirect && !redirect.event.archivedAt && redirect.event.slug !== slug) {
          const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
          const locSeg = explicitLocale ? `/${encodeURIComponent(explicitLocale)}` : '';
          return res.redirect(301, `/i/${encodeURIComponent(redirect.event.slug)}${locSeg}${qs}`);
        }
        return res.status(404).send('Event not found.');
      }

      const user = await optionalAuth(req);
      const isOwnerOrAdmin = Boolean(user && (user.role === 'SUPER_ADMIN' || user.sub === event.ownerId));

      if (event.status !== 'PUBLISHED' && !isOwnerOrAdmin) {
        return res.status(404).send('This event website is not currently published.');
      }
      if (event.visibility === 'PRIVATE' && !isOwnerOrAdmin) {
        return res.status(403).send('This event is set to private.');
      }

      if (event.visibility === 'PASSWORD_PROTECTED' && !isOwnerOrAdmin) {
        const unlockCookie = req.cookies?.[`${GUEST_UNLOCK_COOKIE_PREFIX}ev_${event.id}`];
        if (!unlockCookie || !verifyWeddingUnlockToken(unlockCookie, `ev_${event.id}`)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'private, no-store');
          return res.send(renderEventPasswordGateHtml(event.slug, event.titleEn));
        }
      }

      // Use atomic published snapshot for guests so draft edits never leak live
      const snapshot: PublishedEventSnapshot =
        event.status === 'PUBLISHED' && event.publishedSnapshotJson
          ? safeJsonParse<PublishedEventSnapshot>(event.publishedSnapshotJson, await buildEventSnapshot(event.id))
          : await buildEventSnapshot(event.id, { includeDraftTranslations: true });

      // Optional personalized GuestVerse lookup via opaque ?invite=<token>
      let guestContext: PersonalizedGuestContext | null = null;
      const inviteToken = typeof req.query.invite === 'string' ? req.query.invite.trim() : '';
      if (inviteToken) {
        const guest = await prisma.eventGuest.findFirst({ where: { eventId: event.id, inviteToken } });
        if (guest) {
          guestContext = {
            fullName: guest.fullName,
            guestGroup: guest.guestGroup,
            preferredLocale: guest.preferredLocale,
            maxPartySize: guest.maxPartySize,
            seatingLabel: guest.seatingLabel,
            hotelInfo: guest.hotelInfo,
            travelInfo: guest.travelInfo,
            allowedScheduleIds: safeJsonParse<string[]>(guest.allowedScheduleIdsJson, []),
          };
        }
      }

      // Intelligent Language Resolution: URL locale -> Guest preferredLocale -> Accept-Language -> defaultLocale
      const enabledSet = new Set(snapshot.enabledLocales.map((l) => l.toLowerCase()));
      const findEnabled = (code: string | undefined) => {
        if (!code) return null;
        const lower = code.toLowerCase();
        if (enabledSet.has(lower)) return snapshot.enabledLocales.find((l) => l.toLowerCase() === lower) || null;
        const short = lower.split('-')[0];
        if (enabledSet.has(short)) return snapshot.enabledLocales.find((l) => l.toLowerCase() === short) || null;
        return null;
      };

      let resolvedLocale = findEnabled(explicitLocale) || findEnabled(guestContext?.preferredLocale);
      if (!resolvedLocale) {
        const accept = String(req.headers['accept-language'] || '');
        for (const part of accept.split(',')) {
          const langCode = part.split(';')[0]?.trim();
          const match = findEnabled(langCode);
          if (match) {
            resolvedLocale = match;
            break;
          }
        }
      }
      resolvedLocale = resolvedLocale || snapshot.defaultLocale || 'en';

      // Real confirmed headcount across ALL locales
      const agg = await prisma.eventRegistration.aggregate({
        where: { eventId: event.id, attendanceStatus: 'ATTENDING' },
        _sum: { attendeeCount: true },
      });
      const confirmedHeadcount = agg._sum.attendeeCount || 0;

      // Record real visit analytics for published events
      if (event.status === 'PUBLISHED') {
        const dayBucket = new Date().toISOString().slice(0, 10);
        prisma.eventAnalyticsDay
          .upsert({
            where: { eventId_dayBucket_locale: { eventId: event.id, dayBucket, locale: resolvedLocale } },
            create: { eventId: event.id, dayBucket, locale: resolvedLocale, visits: 1 },
            update: { visits: { increment: 1 } },
          })
          .catch(() => {});
      }

      const html = renderUniversalEventSsrHtml({
        snapshot,
        locale: resolvedLocale,
        baseUrl: resolveBaseUrl(req),
        isPreview: event.status !== 'PUBLISHED',
        confirmedHeadcount,
        approvedMessages: event.guestMessages.map((m) => ({
          authorName: m.authorName,
          relation: m.relation,
          message: m.message,
          createdAt: m.createdAt.toISOString(),
        })),
        guestContext,
      });

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', event.visibility === 'PUBLIC' && !guestContext ? 'public, max-age=15' : 'private, no-store');
      res.send(html);
    } catch (err) {
      next(err);
    }
  };

  app.get('/i/:slug', publicViewLimiter, renderEventSsrHandler);
  app.get('/i/:slug/:locale', publicViewLimiter, renderEventSsrHandler);
  app.get('/e/:slug', publicViewLimiter, renderEventSsrHandler);
  app.get('/e/:slug/:locale', publicViewLimiter, renderEventSsrHandler);

  // Live Published Wedding Website SSR Route (GET /:slug) + Custom Domain Resolution
  app.get('/:slug', publicViewLimiter, async (req: AuthenticatedRequest, res, next) => {
    const slug = String(req.params.slug || '').toLowerCase();
    if (!slug || RESERVED_PATHS.has(slug) || slug.includes('.')) {
      return next();
    }

    try {
      const wedding = await prisma.wedding.findFirst({
        where: { slug, archivedAt: null },
        include: {
          theme: true,
          events: { orderBy: { sortOrder: 'asc' } },
          mediaAssets: true,
          loveStories: { include: { mediaAsset: true }, orderBy: { sortOrder: 'asc' } },
          blessings: { where: { status: 'APPROVED' }, orderBy: { createdAt: 'desc' } },
          guestUploads: { where: { status: 'APPROVED' }, include: { mediaAsset: true }, orderBy: { createdAt: 'desc' } },
        },
      });

      if (!wedding) return next();

      const user = await optionalAuth(req);
      const isOwnerOrAdmin = Boolean(user && (user.role === 'SUPER_ADMIN' || user.sub === wedding.ownerId));

      // Unpublished / Draft / Private weddings are strictly hidden from guests
      if (wedding.status !== 'PUBLISHED' && !isOwnerOrAdmin) {
        return res.status(404).send('This wedding invitation is not currently published.');
      }
      if (wedding.visibility === 'PRIVATE' && !isOwnerOrAdmin) {
        return res.status(403).send('This wedding invitation is set to private.');
      }

      const baseUrl = resolveBaseUrl(req);
      const publicData = buildPublicWeddingData(wedding, baseUrl);

      if (wedding.visibility === 'PASSWORD_PROTECTED' && !isOwnerOrAdmin) {
        const unlockCookie = req.cookies?.[`${GUEST_UNLOCK_COOKIE_PREFIX}${wedding.id}`];
        if (!unlockCookie || !verifyWeddingUnlockToken(unlockCookie, wedding.id)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'private, no-store');
          return res.send(renderWeddingPasswordGateHtml(wedding.slug, publicData.og.title, baseUrl));
        }
      }

      // Record QR scan if arrived via ?src=qr
      if (req.query.src === 'qr' && wedding.status === 'PUBLISHED') {
        const dayBucket = new Date().toISOString().slice(0, 10);
        prisma.weddingAnalytics
          .upsert({
            where: { weddingId_dayBucket: { weddingId: wedding.id, dayBucket } },
            create: { weddingId: wedding.id, dayBucket, qrScans: 1 },
            update: { qrScans: { increment: 1 } },
          })
          .catch(() => {});
      }

      const html = renderLiveWeddingSsrHtml(publicData, wedding.status !== 'PUBLISHED');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', wedding.visibility === 'PUBLIC' ? 'public, max-age=15' : 'private, no-store');
      res.send(html);
    } catch (err) {
      next(err);
    }
  });

  // Central Error Handler (Logs real runtime errors to SystemErrorLog for Super Admin monitoring)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    const errCode =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    const isSchemaMissing = errCode === 'P2021' || errCode === 'P2022' || /does not exist|no such table/i.test(message);

    if (!isSchemaMissing) {
      prisma.systemErrorLog
        .create({
          data: { route: req.path.slice(0, 160), method: req.method, statusCode: 500, message: message.slice(0, 400) },
        })
        .catch(() => {});
    }

    if (req.path.startsWith('/api/')) {
      res.status(500).json({
        ok: false,
        data: null,
        error: {
          code: 'INTERNAL_ERROR',
          message: process.env.NODE_ENV === 'production' ? 'An internal error occurred.' : message,
        },
      });
      return;
    }
    res.status(500).send('Internal Server Error');
  });

  return app;
}
