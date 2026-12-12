import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.ts';
import {
  requireAuth,
  type AuthenticatedRequest,
} from '../authMiddleware.ts';
import { resolveBaseUrl } from './studioRoutes.ts';
import { EVENTVERSE_THEMES, getThemeDefinition } from '../eventThemes.ts';
import { SUPPORTED_LOCALES } from '../locales.ts';
import {
  buildEventSnapshot,
  evaluateEventReadiness,
  extractTranslatableSourceFields,
  getAllCategoriesWithCustom,
  isValidHttpUrl,
  isValidPhoneE164,
  resolveCategoryDef,
} from '../eventService.ts';
import {
  getAuraAiStatus,
  runAuraInviteConversation,
  synthesizeAuraVoice,
  transcribeAuraAudio,
  translateEventFields,
} from '../auraAiService.ts';
import { safeJsonParse } from '../validationService.ts';

function sanitizePlainText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

function slugify(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export const v1InvitationPublicRouter = Router();
export const v1InvitationAuthRouter = Router();

const auraPublicLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 24,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, data: null, error: { code: 'RATE_LIMITED', message: 'Too many Aura+ requests. Please pause for a moment.' } },
});

const rsvpLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, data: null, error: { code: 'RATE_LIMITED', message: 'Too many RSVP submissions. Please try again shortly.' } },
});

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/x-m4a',
  'audio/aac',
]);

const voiceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const cleanMime = file.mimetype.split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(cleanMime)) {
      cb(new Error('Unsupported audio format. Please record or upload WebM, MP4/M4A, OGG, MP3, or WAV audio.'));
      return;
    }
    cb(null, true);
  },
});

async function generateUniqueInvitationSlug(baseRaw: string, excludeEventId?: string): Promise<string> {
  const base = slugify(baseRaw || 'invitation') || 'invitation';
  for (let i = 0; i < 12; i++) {
    const candidate = i === 0 ? base : `${base}-${crypto.randomBytes(2).toString('hex')}`;
    const [existingEvent, existingRedirect] = await Promise.all([
      prisma.event.findFirst({
        where: { slug: candidate, ...(excludeEventId ? { id: { not: excludeEventId } } : {}) },
        select: { id: true },
      }),
      prisma.eventSlugRedirect.findUnique({ where: { oldSlug: candidate }, select: { id: true } }),
    ]);
    if (!existingEvent && !existingRedirect) return candidate;
  }
  return `${base}-${crypto.randomBytes(4).toString('hex')}`;
}

function getDefaultVisibilityForCategory(group: string): 'UNLISTED' | 'PUBLIC' {
  // Privacy-first: personal, birthday, family, wedding, school events default to UNLISTED (link-only)
  return group === 'PERSONAL' || group === 'CUSTOM' ? 'UNLISTED' : 'UNLISTED';
}

function hashIp(ip: string): string {
  return crypto.createHash('sha256').update(`starvnt-rsvp:${ip}`).digest('hex').slice(0, 16);
}

// ============================================================================
// PUBLIC ROUTES (Templates Catalog, Published Guest Invitations & Public RSVP)
// ============================================================================

v1InvitationPublicRouter.get('/templates', async (_req, res, next) => {
  try {
    const categories = await getAllCategoriesWithCustom();
    res.json({
      ok: true,
      data: {
        categories,
        themes: EVENTVERSE_THEMES,
        locales: SUPPORTED_LOCALES,
        ai: getAuraAiStatus(),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// AUTHENTICATED AURA+ AI CREATION ROUTES (Mandatory Free Account Required)
// ============================================================================

const auraChatSchema = z.object({
  message: z.string().trim().min(1).max(1500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1000),
      })
    )
    .max(16)
    .optional(),
  currentDraft: z.record(z.string(), z.unknown()).optional(),
});

v1InvitationAuthRouter.use('/aura', requireAuth);

v1InvitationAuthRouter.post('/aura/chat', auraPublicLimiter, async (req: AuthenticatedRequest, res) => {
  const parsed = auraChatSchema.safeParse(req.body);
  if (!parsed.success) {
    return void res.status(400).json({
      ok: false,
      data: null,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid Aura+ message.' },
    });
  }

  const aiStatus = getAuraAiStatus();
  if (!aiStatus.geminiConfigured) {
    return void res.status(503).json({
      ok: false,
      data: null,
      error: {
        code: 'AI_UNAVAILABLE',
        message: 'Aura+ AI is currently unavailable because GEMINI_API_KEY is not configured on this server. You can continue creating your invitation step-by-step.',
      },
    });
  }

  try {
    const result = await runAuraInviteConversation({
      message: parsed.data.message,
      history: parsed.data.history || [],
      currentDraft: parsed.data.currentDraft || {},
      userId: req.user!.sub,
    });
    res.json({ ok: true, data: result, error: null });
  } catch (err) {
    res.status(503).json({
      ok: false,
      data: null,
      error: {
        code: 'AI_ERROR',
        message: err instanceof Error ? err.message : 'Aura+ could not process your request right now.',
      },
    });
  }
});

v1InvitationAuthRouter.post('/aura/transcribe', auraPublicLimiter, (req: AuthenticatedRequest, res) => {
  const aiStatus = getAuraAiStatus();
  if (!aiStatus.geminiConfigured) {
    return void res.status(503).json({
      ok: false,
      data: null,
      error: {
        code: 'AI_UNAVAILABLE',
        message: 'Voice transcription requires GEMINI_API_KEY on this server. Please use browser microphone dictation or type your event details.',
      },
    });
  }

  voiceUpload.single('audio')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'INVALID_AUDIO', message: uploadErr instanceof Error ? uploadErr.message : 'Invalid audio upload.' },
      });
    }
    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'NO_AUDIO', message: 'Please record a voice message before transcribing.' },
      });
    }

    const buffer = req.file.buffer;
    const cleanMime = req.file.mimetype.split(';')[0].trim().toLowerCase();
    const preferredLocale = typeof req.body?.locale === 'string' ? req.body.locale.trim().slice(0, 12) : undefined;

    try {
      const result = await transcribeAuraAudio({
        buffer,
        mimeType: cleanMime,
        preferredLocale,
        userId: req.user!.sub,
      });
      res.json({ ok: true, data: result, error: null });
    } catch (err) {
      res.status(503).json({
        ok: false,
        data: null,
        error: {
          code: 'TRANSCRIBE_FAILED',
          message: err instanceof Error ? err.message : 'Could not transcribe voice recording.',
        },
      });
    } finally {
      // Zero retention: overwrite temporary audio buffer immediately
      buffer.fill(0);
    }
  });
});

v1InvitationAuthRouter.post('/aura/speak', auraPublicLimiter, async (req: AuthenticatedRequest, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 420) {
    return void res.status(400).json({
      ok: false,
      data: null,
      error: { code: 'VALIDATION_ERROR', message: 'Text must be between 1 and 420 characters.' },
    });
  }
  const aiStatus = getAuraAiStatus();
  if (!aiStatus.geminiConfigured) {
    return void res.status(503).json({
      ok: false,
      data: null,
      error: { code: 'AI_UNAVAILABLE', message: 'Server voice replies require GEMINI_API_KEY.' },
    });
  }
  try {
    const audio = await synthesizeAuraVoice({ text, userId: req.user!.sub });
    res.json({ ok: true, data: audio, error: null });
  } catch (err) {
    res.status(503).json({
      ok: false,
      data: null,
      error: { code: 'TTS_FAILED', message: err instanceof Error ? err.message : 'Voice reply failed.' },
    });
  }
});

v1InvitationPublicRouter.get('/public/invitations/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    let event = await prisma.event.findFirst({
      where: { slug, archivedAt: null, status: 'PUBLISHED' },
      select: {
        id: true,
        slug: true,
        categoryKey: true,
        visibility: true,
        themeKey: true,
        defaultLocale: true,
        enabledLocalesJson: true,
        publishedSnapshotJson: true,
        publishedRevision: true,
      },
    });
    if (!event) {
      const redir = await prisma.eventSlugRedirect.findUnique({
        where: { oldSlug: slug },
        include: { event: { select: { slug: true, status: true, archivedAt: true } } },
      });
      if (redir && redir.event.status === 'PUBLISHED' && !redir.event.archivedAt) {
        return void res.json({
          ok: true,
          data: { redirectToSlug: redir.event.slug, canonicalUrl: `${resolveBaseUrl(req)}/i/${redir.event.slug}` },
          error: null,
        });
      }
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Invitation not found.' } });
    }
    if (event.visibility === 'PRIVATE' || event.visibility === 'PASSWORD_PROTECTED') {
      return void res.status(403).json({
        ok: false,
        data: null,
        error: { code: 'RESTRICTED', message: 'This invitation requires host permission or a guest password.' },
      });
    }
    const snapshot = event.publishedSnapshotJson
      ? safeJsonParse(event.publishedSnapshotJson, await buildEventSnapshot(event.id))
      : await buildEventSnapshot(event.id);
    const baseUrl = resolveBaseUrl(req);
    res.json({
      ok: true,
      data: {
        slug: event.slug,
        canonicalUrl: `${baseUrl}/i/${event.slug}`,
        publishedRevision: event.publishedRevision,
        snapshot,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

const publicInviteRsvpSchema = z.object({
  guestName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(160).optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  attendanceStatus: z.enum(['ATTENDING', 'MAYBE', 'DECLINED']).default('ATTENDING'),
  attendeeCount: z.coerce.number().int().min(1).max(20).default(1),
  dietaryPreferences: z.string().trim().max(240).optional().or(z.literal('')),
  personalMessage: z.string().trim().max(500).optional().or(z.literal('')),
  submittedLocale: z.string().trim().max(12).optional(),
  inviteToken: z.string().trim().max(80).optional(),
});

v1InvitationPublicRouter.post('/public/invitations/:slug/rsvp', rsvpLimiter, async (req, res, next) => {
  try {
    const parsed = publicInviteRsvpSchema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid RSVP details.' },
      });
    }
    const slug = String(req.params.slug || '').toLowerCase().trim();
    const event = await prisma.event.findFirst({
      where: { slug, status: 'PUBLISHED', archivedAt: null },
      select: { id: true, visibility: true, rsvpCapacity: true },
    });
    if (!event || event.visibility === 'PRIVATE') {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Invitation not found.' } });
    }

    const d = parsed.data;
    const cleanName = sanitizePlainText(d.guestName, 120);
    const cleanEmail = (d.email || '').trim().toLowerCase();
    const cleanPhone = (d.phone || '').trim();
    const ipFingerprint = hashIp(req.ip || 'unknown');

    // Duplicate RSVP check by email, phone, or exact guest name within the same event
    const duplicate = await prisma.eventRegistration.findFirst({
      where: {
        eventId: event.id,
        OR: [
          ...(cleanEmail ? [{ email: cleanEmail }] : []),
          ...(cleanPhone ? [{ phoneE164: cleanPhone }] : []),
          { guestName: cleanName },
        ],
      },
      select: { id: true, checkInToken: true, attendanceStatus: true },
    });

    if (duplicate) {
      return void res.status(409).json({
        ok: false,
        data: { existingRegistrationId: duplicate.id, attendanceStatus: duplicate.attendanceStatus },
        error: {
          code: 'DUPLICATE_RSVP',
          message: 'An RSVP for this guest has already been recorded for this invitation. Please contact the host if you need to update your attendance.',
        },
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      // All RSVP transactions touch the event so Mongo detects cross-locale write conflicts.
      await tx.event.update({ where: { id: event.id }, data: { rsvpRevision: { increment: 1 } } });
      if (d.attendanceStatus === 'ATTENDING' && event.rsvpCapacity != null) {
        const agg = await tx.eventRegistration.aggregate({
          where: { eventId: event.id, attendanceStatus: 'ATTENDING' },
          _sum: { attendeeCount: true },
        });
        const used = agg._sum.attendeeCount || 0;
        if (used + d.attendeeCount > event.rsvpCapacity) {
          throw new Error('CAPACITY_FULL');
        }
      }

      const checkInToken = crypto.randomBytes(16).toString('hex');
      const registration = await tx.eventRegistration.create({
        data: {
          eventId: event.id,
          guestName: cleanName,
          email: cleanEmail,
          phoneE164: cleanPhone || null,
          attendanceStatus: d.attendanceStatus,
          attendeeCount: d.attendanceStatus === 'DECLINED' ? 0 : d.attendeeCount,
          dietaryPreferences: sanitizePlainText(d.dietaryPreferences || '', 240),
          personalMessage: sanitizePlainText(d.personalMessage || '', 500),
          submittedLocale: d.submittedLocale || 'en',
          checkInToken,
          submittedIpHash: ipFingerprint,
        },
      });
      return registration;
    });

    res.status(201).json({
      ok: true,
      data: {
        id: result.id,
        attendanceStatus: result.attendanceStatus,
        attendeeCount: result.attendeeCount,
        checkInToken: result.checkInToken,
      },
      error: null,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'CAPACITY_FULL') {
      return void res.status(409).json({
        ok: false,
        data: null,
        error: { code: 'CAPACITY_FULL', message: 'This event has reached its maximum guest capacity.' },
      });
    }
    next(err);
  }
});

// ============================================================================
// AUTHENTICATED INVITATION ROUTES (Simple Host Hub + Idempotent Local Draft Sync)
// ============================================================================

v1InvitationAuthRouter.use('/invitations', requireAuth);
v1InvitationAuthRouter.use('/media/upload-url', requireAuth);

async function ensureOwnedInvitation(eventId: string, req: AuthenticatedRequest, res: Response) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) {
    res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Invitation not found.' } });
    return null;
  }
  if (event.ownerId !== req.user!.sub && req.user!.role !== 'SUPER_ADMIN') {
    res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'You do not have access to this invitation.' } });
    return null;
  }
  return event;
}

v1InvitationAuthRouter.get('/invitations', async (req: AuthenticatedRequest, res, next) => {
  try {
    const includeArchived = req.query.includeArchived === 'true';
    const events = await prisma.event.findMany({
      where: {
        ownerId: req.user!.sub,
        ...(includeArchived ? {} : { archivedAt: null }),
      },
      include: {
        translations: { select: { locale: true, fieldKey: true, status: true, approvedText: true } },
        scheduleItems: { select: { titleEn: true, startUtc: true, endUtc: true } },
        _count: { select: { registrations: true, guests: true, mediaAssets: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const eventIds = events.map((e) => e.id);
    const attendingSums = eventIds.length
      ? await prisma.eventRegistration.groupBy({
          by: ['eventId'],
          where: { eventId: { in: eventIds }, attendanceStatus: 'ATTENDING' },
          _sum: { attendeeCount: true },
        })
      : [];
    const attendingByEvent = new Map(attendingSums.map((r) => [r.eventId, r._sum.attendeeCount || 0]));
    const baseUrl = resolveBaseUrl(req);

    const items = events.map((ev) => {
      const readiness = evaluateEventReadiness(ev);
      return {
        id: ev.id,
        slug: ev.slug,
        clientDraftId: ev.clientDraftId,
        categoryKey: ev.categoryKey,
        status: ev.archivedAt ? 'ARCHIVED' : ev.status,
        visibility: ev.visibility,
        titleEn: ev.titleEn,
        subtitleEn: ev.subtitleEn,
        hostNameEn: ev.hostNameEn,
        startUtc: ev.startUtc,
        endUtc: ev.endUtc,
        displayTimezone: ev.displayTimezone,
        venueName: ev.venueName,
        venueAddress: ev.venueAddress,
        isVirtual: ev.isVirtual,
        themeKey: ev.themeKey,
        defaultLocale: ev.defaultLocale,
        enabledLocales: safeJsonParse<string[]>(ev.enabledLocalesJson, ['en']),
        publishedRevision: ev.publishedRevision,
        publishedAt: ev.publishedAt,
        updatedAt: ev.updatedAt,
        canonicalUrl: `${baseUrl}/i/${ev.slug}`,
        rsvpCount: ev._count.registrations,
        attendingHeadcount: attendingByEvent.get(ev.id) || 0,
        guestCount: ev._count.guests,
        mediaCount: ev._count.mediaAssets,
        readiness,
      };
    });

    res.json({ ok: true, data: { invitations: items }, error: null });
  } catch (err) {
    next(err);
  }
});

const syncDraftSchema = z.object({
  clientDraftId: z.string().trim().min(6).max(80).optional(),
  existingEventId: z.string().trim().min(1).max(80).optional(),
  overwriteConfirmed: z.boolean().optional(),
  categoryKey: z.string().trim().min(1).max(60).default('wedding'),
  titleEn: z.string().trim().max(180).default(''),
  subtitleEn: z.string().trim().max(260).optional(),
  descriptionEn: z.string().trim().max(10000).optional(),
  welcomeMessageEn: z.string().trim().max(2000).optional(),
  thankYouMessageEn: z.string().trim().max(1200).optional(),
  hostNameEn: z.string().trim().max(160).optional(),
  startUtc: z.string().nullable().optional(),
  endUtc: z.string().nullable().optional(),
  displayTimezone: z.string().trim().max(64).optional(),
  venueName: z.string().trim().max(200).optional(),
  venueAddress: z.string().trim().max(400).optional(),
  venueMapsUrl: z.string().trim().max(1500).optional(),
  isVirtual: z.boolean().optional(),
  contactLabel: z.string().trim().max(120).optional(),
  contactPhoneE164: z.string().trim().max(30).nullable().optional(),
  contactPhoneApproved: z.boolean().optional(),
  contactEmail: z.string().trim().max(160).optional(),
  themeKey: z.string().trim().max(60).optional(),
  themeOverrides: z.record(z.string(), z.string()).optional(),
  reducedMotion: z.boolean().optional(),
  defaultLocale: z.string().trim().max(12).optional(),
  enabledLocales: z.array(z.string().trim().min(2).max(12)).max(15).optional(),
  visibility: z.enum(['PUBLIC', 'UNLISTED', 'PASSWORD_PROTECTED', 'PRIVATE']).optional(),
  slug: z.string().trim().max(90).optional(),
  categoryData: z.record(z.string(), z.string()).optional(),
  sections: z.array(z.object({ key: z.string(), enabled: z.boolean() })).optional(),
  scheduleItems: z
    .array(
      z.object({
        titleEn: z.string().trim().min(1).max(160),
        descriptionEn: z.string().trim().max(600).optional(),
        startUtc: z.string().nullable().optional(),
        endUtc: z.string().nullable().optional(),
        venueName: z.string().trim().max(200).optional(),
        dressCodeEn: z.string().trim().max(140).optional(),
      })
    )
    .max(20)
    .optional(),
});

v1InvitationAuthRouter.post('/invitations/sync', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = syncDraftSchema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid draft sync payload.' },
      });
    }

    const d = parsed.data;
    const cat = await resolveCategoryDef(d.categoryKey);
    const themeKey = d.themeKey ? getThemeDefinition(d.themeKey).key : getThemeDefinition(cat.defaultThemeFamily === 'WEDDING' ? 'royal-bengal' : cat.defaultThemeFamily === 'BIRTHDAY' ? 'pastel-dream' : cat.defaultThemeFamily === 'CORPORATE' ? 'corporate-blue' : 'classic-universal').key;

    const parseDateOrNull = (iso: string | null | undefined): Date | null => {
      if (!iso) return null;
      const dt = new Date(iso);
      return Number.isNaN(dt.getTime()) ? null : dt;
    };

    const enabledLocales = d.enabledLocales && d.enabledLocales.length > 0
      ? Array.from(new Set(['en', ...d.enabledLocales]))
      : ['en'];
    const defaultLocale = d.defaultLocale && enabledLocales.includes(d.defaultLocale) ? d.defaultLocale : enabledLocales[0];

    const sectionsJson = JSON.stringify(
      d.sections && d.sections.length > 0
        ? d.sections
        : cat.defaultSections.map((key) => ({ key, enabled: true }))
    );

    // Check idempotency by (ownerId, clientDraftId) or existingEventId
    let existing = d.clientDraftId
      ? await prisma.event.findFirst({ where: { ownerId: req.user!.sub, clientDraftId: d.clientDraftId } })
      : null;

    if (!existing && d.existingEventId) {
      const byId = await prisma.event.findUnique({ where: { id: d.existingEventId } });
      if (byId && (byId.ownerId === req.user!.sub || req.user!.role === 'SUPER_ADMIN')) {
        existing = byId;
      }
    }

    if (existing && existing.status === 'PUBLISHED' && !d.overwriteConfirmed && !d.existingEventId) {
      return void res.status(409).json({
        ok: false,
        data: { eventId: existing.id, slug: existing.slug },
        error: {
          code: 'SYNC_CONFLICT',
          message: 'This local draft matches an already published invitation. Confirm whether you want to update it or save as a new copy.',
        },
      });
    }

    const commonData = {
      categoryKey: cat.key,
      titleEn: sanitizePlainText(d.titleEn, 180),
      subtitleEn: sanitizePlainText(d.subtitleEn || '', 260),
      descriptionEn: sanitizePlainText(d.descriptionEn || '', 10000),
      welcomeMessageEn: sanitizePlainText(d.welcomeMessageEn || '', 2000),
      thankYouMessageEn: sanitizePlainText(d.thankYouMessageEn || '', 1200),
      hostNameEn: sanitizePlainText(d.hostNameEn || '', 160),
      startUtc: parseDateOrNull(d.startUtc),
      endUtc: parseDateOrNull(d.endUtc),
      displayTimezone: d.displayTimezone || 'Asia/Kolkata',
      venueName: sanitizePlainText(d.venueName || '', 200),
      venueAddress: sanitizePlainText(d.venueAddress || '', 400),
      venueMapsUrl: (d.venueMapsUrl || '').trim().slice(0, 1500),
      isVirtual: Boolean(d.isVirtual),
      contactLabel: sanitizePlainText(d.contactLabel || '', 120),
      contactPhoneE164: d.contactPhoneE164 ? d.contactPhoneE164.trim() : null,
      contactPhoneApproved: Boolean(d.contactPhoneApproved),
      contactEmail: (d.contactEmail || '').trim().slice(0, 160),
      themeKey,
      themeOverridesJson: JSON.stringify(d.themeOverrides || {}),
      reducedMotion: Boolean(d.reducedMotion),
      defaultLocale,
      enabledLocalesJson: JSON.stringify(enabledLocales),
      categoryDataJson: JSON.stringify(d.categoryData || {}),
      sectionsJson,
    };

    let event;
    let created = false;
    if (existing) {
      let nextSlug = existing.slug;
      if (d.slug && slugify(d.slug) && slugify(d.slug) !== existing.slug) {
        const requested = slugify(d.slug);
        const taken = await prisma.event.findFirst({ where: { slug: requested, id: { not: existing.id } }, select: { id: true } });
        if (!taken) {
          if (existing.status === 'PUBLISHED') {
            await prisma.eventSlugRedirect.upsert({
              where: { oldSlug: existing.slug },
              create: { oldSlug: existing.slug, eventId: existing.id },
              update: { eventId: existing.id },
            });
          }
          nextSlug = requested;
        }
      }

      event = await prisma.event.update({
        where: { id: existing.id },
        data: {
          ...commonData,
          slug: nextSlug,
          visibility: d.visibility || existing.visibility,
          sourceRevision: { increment: 1 },
        },
      });
    } else {
      created = true;
      const slug = await generateUniqueInvitationSlug(d.slug || d.titleEn || cat.label);
      event = await prisma.event.create({
        data: {
          ownerId: req.user!.sub,
          slug,
          clientDraftId: d.clientDraftId || null,
          visibility: d.visibility || getDefaultVisibilityForCategory(cat.group),
          status: 'DRAFT',
          preferredTone: cat.defaultTone,
          ...commonData,
        },
      });
    }

    // Sync schedule items cleanly if supplied
    if (Array.isArray(d.scheduleItems)) {
      await prisma.eventScheduleItem.deleteMany({ where: { eventId: event.id } });
      if (d.scheduleItems.length > 0) {
        await prisma.eventScheduleItem.createMany({
          data: d.scheduleItems.map((item, idx) => ({
            eventId: event.id,
            titleEn: sanitizePlainText(item.titleEn, 160),
            descriptionEn: sanitizePlainText(item.descriptionEn || '', 600),
            startUtc: parseDateOrNull(item.startUtc),
            endUtc: parseDateOrNull(item.endUtc),
            venueName: sanitizePlainText(item.venueName || '', 200),
            dressCodeEn: sanitizePlainText(item.dressCodeEn || '', 140),
            sortOrder: idx,
          })),
        });
      }
    }

    const full = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      include: {
        translations: { select: { locale: true, fieldKey: true, status: true, approvedText: true } },
        scheduleItems: { orderBy: { sortOrder: 'asc' } },
      },
    });
    const baseUrl = resolveBaseUrl(req);

    res.status(created ? 201 : 200).json({
      ok: true,
      data: {
        created,
        event: full,
        canonicalUrl: `${baseUrl}/i/${full.slug}`,
        readiness: evaluateEventReadiness(full),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1InvitationAuthRouter.post('/invitations', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = syncDraftSchema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid invitation payload.' },
      });
    }
    const d = parsed.data;
    const cat = await resolveCategoryDef(d.categoryKey);
    const slug = await generateUniqueInvitationSlug(d.slug || d.titleEn || cat.label);
    const enabledLocales = d.enabledLocales?.length ? Array.from(new Set(['en', ...d.enabledLocales])) : ['en'];
    const defaultLocale = d.defaultLocale && enabledLocales.includes(d.defaultLocale) ? d.defaultLocale : 'en';

    const event = await prisma.event.create({
      data: {
        ownerId: req.user!.sub,
        slug,
        clientDraftId: d.clientDraftId || null,
        categoryKey: cat.key,
        status: 'DRAFT',
        visibility: d.visibility || getDefaultVisibilityForCategory(cat.group),
        titleEn: sanitizePlainText(d.titleEn, 180),
        subtitleEn: sanitizePlainText(d.subtitleEn || '', 260),
        descriptionEn: sanitizePlainText(d.descriptionEn || '', 10000),
        welcomeMessageEn: sanitizePlainText(d.welcomeMessageEn || '', 2000),
        thankYouMessageEn: sanitizePlainText(d.thankYouMessageEn || '', 1200),
        hostNameEn: sanitizePlainText(d.hostNameEn || '', 160),
        startUtc: d.startUtc ? new Date(d.startUtc) : null,
        endUtc: d.endUtc ? new Date(d.endUtc) : null,
        displayTimezone: d.displayTimezone || 'Asia/Kolkata',
        venueName: sanitizePlainText(d.venueName || '', 200),
        venueAddress: sanitizePlainText(d.venueAddress || '', 400),
        venueMapsUrl: (d.venueMapsUrl || '').trim().slice(0, 1500),
        isVirtual: Boolean(d.isVirtual),
        contactLabel: sanitizePlainText(d.contactLabel || '', 120),
        contactPhoneE164: d.contactPhoneE164 ? d.contactPhoneE164.trim() : null,
        contactPhoneApproved: Boolean(d.contactPhoneApproved),
        contactEmail: (d.contactEmail || '').trim().slice(0, 160),
        themeKey: d.themeKey ? getThemeDefinition(d.themeKey).key : 'royal-bengal',
        themeOverridesJson: JSON.stringify(d.themeOverrides || {}),
        reducedMotion: Boolean(d.reducedMotion),
        defaultLocale,
        enabledLocalesJson: JSON.stringify(enabledLocales),
        preferredTone: cat.defaultTone,
        categoryDataJson: JSON.stringify(d.categoryData || {}),
        sectionsJson: JSON.stringify(cat.defaultSections.map((key) => ({ key, enabled: true }))),
      },
      include: {
        translations: { select: { locale: true, fieldKey: true, status: true, approvedText: true } },
        scheduleItems: { orderBy: { sortOrder: 'asc' } },
      },
    });

    res.status(201).json({
      ok: true,
      data: {
        event,
        canonicalUrl: `${resolveBaseUrl(req)}/i/${event.slug}`,
        readiness: evaluateEventReadiness(event),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1InvitationAuthRouter.get('/invitations/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await ensureOwnedInvitation(String(req.params.id), req, res);
    if (!owned) return;
    const event = await prisma.event.findUniqueOrThrow({
      where: { id: owned.id },
      include: {
        scheduleItems: { orderBy: { sortOrder: 'asc' } },
        participants: { orderBy: { sortOrder: 'asc' } },
        mediaAssets: { orderBy: { createdAt: 'asc' } },
        translations: { orderBy: [{ locale: 'asc' }, { fieldKey: 'asc' }] },
        guests: { orderBy: { createdAt: 'desc' } },
        registrations: { orderBy: { createdAt: 'desc' }, take: 200 },
      },
    });
    res.json({
      ok: true,
      data: {
        event,
        canonicalUrl: `${resolveBaseUrl(req)}/i/${event.slug}`,
        readiness: evaluateEventReadiness(event),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1InvitationAuthRouter.patch('/invitations/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await ensureOwnedInvitation(String(req.params.id), req, res);
    if (!owned) return;

    const parsed = syncDraftSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid update payload.' },
      });
    }
    const d = parsed.data;
    const updateData: Record<string, unknown> = {};

    if (d.titleEn !== undefined) updateData.titleEn = sanitizePlainText(d.titleEn, 180);
    if (d.subtitleEn !== undefined) updateData.subtitleEn = sanitizePlainText(d.subtitleEn, 260);
    if (d.descriptionEn !== undefined) updateData.descriptionEn = sanitizePlainText(d.descriptionEn, 10000);
    if (d.welcomeMessageEn !== undefined) updateData.welcomeMessageEn = sanitizePlainText(d.welcomeMessageEn, 2000);
    if (d.thankYouMessageEn !== undefined) updateData.thankYouMessageEn = sanitizePlainText(d.thankYouMessageEn, 1200);
    if (d.hostNameEn !== undefined) updateData.hostNameEn = sanitizePlainText(d.hostNameEn, 160);
    if (d.categoryKey !== undefined) updateData.categoryKey = (await resolveCategoryDef(d.categoryKey)).key;
    if (d.startUtc !== undefined) updateData.startUtc = d.startUtc ? new Date(d.startUtc) : null;
    if (d.endUtc !== undefined) updateData.endUtc = d.endUtc ? new Date(d.endUtc) : null;
    if (d.displayTimezone !== undefined) updateData.displayTimezone = d.displayTimezone;
    if (d.venueName !== undefined) updateData.venueName = sanitizePlainText(d.venueName, 200);
    if (d.venueAddress !== undefined) updateData.venueAddress = sanitizePlainText(d.venueAddress, 400);
    if (d.venueMapsUrl !== undefined) updateData.venueMapsUrl = d.venueMapsUrl.trim().slice(0, 1500);
    if (d.isVirtual !== undefined) updateData.isVirtual = d.isVirtual;
    if (d.contactLabel !== undefined) updateData.contactLabel = sanitizePlainText(d.contactLabel, 120);
    if (d.contactPhoneE164 !== undefined) updateData.contactPhoneE164 = d.contactPhoneE164 ? d.contactPhoneE164.trim() : null;
    if (d.contactPhoneApproved !== undefined) updateData.contactPhoneApproved = d.contactPhoneApproved;
    if (d.contactEmail !== undefined) updateData.contactEmail = d.contactEmail.trim().slice(0, 160);
    if (d.themeKey !== undefined) updateData.themeKey = getThemeDefinition(d.themeKey).key;
    if (d.themeOverrides !== undefined) updateData.themeOverridesJson = JSON.stringify(d.themeOverrides);
    if (d.reducedMotion !== undefined) updateData.reducedMotion = d.reducedMotion;
    if (d.defaultLocale !== undefined) updateData.defaultLocale = d.defaultLocale;
    if (d.enabledLocales !== undefined) updateData.enabledLocalesJson = JSON.stringify(Array.from(new Set(['en', ...d.enabledLocales])));
    if (d.visibility !== undefined) updateData.visibility = d.visibility;
    if (d.categoryData !== undefined) updateData.categoryDataJson = JSON.stringify(d.categoryData);
    if (d.sections !== undefined) updateData.sectionsJson = JSON.stringify(d.sections);

    // Custom slug change with 301 EventSlugRedirect preservation on published invitations
    if (d.slug !== undefined) {
      const nextSlug = slugify(d.slug);
      if (nextSlug && nextSlug !== owned.slug) {
        const collision = await prisma.event.findFirst({ where: { slug: nextSlug, id: { not: owned.id } }, select: { id: true } });
        if (collision) {
          return void res.status(409).json({
            ok: false,
            data: null,
            error: { code: 'SLUG_TAKEN', message: `Invitation link "/i/${nextSlug}" is already taken.` },
          });
        }
        if (owned.status === 'PUBLISHED' || owned.publishedRevision > 0) {
          await prisma.eventSlugRedirect.upsert({
            where: { oldSlug: owned.slug },
            create: { oldSlug: owned.slug, eventId: owned.id },
            update: { eventId: owned.id },
          });
        }
        // If reclaiming a previous old slug of this same event, remove its redirect loop
        await prisma.eventSlugRedirect.deleteMany({ where: { oldSlug: nextSlug, eventId: owned.id } });
        updateData.slug = nextSlug;
      }
    }

    updateData.sourceRevision = { increment: 1 };

    const updated = await prisma.event.update({
      where: { id: owned.id },
      data: updateData,
      include: {
        translations: { select: { locale: true, fieldKey: true, status: true, approvedText: true } },
        scheduleItems: { orderBy: { sortOrder: 'asc' } },
      },
    });

    res.json({
      ok: true,
      data: {
        event: updated,
        canonicalUrl: `${resolveBaseUrl(req)}/i/${updated.slug}`,
        readiness: evaluateEventReadiness(updated),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1InvitationAuthRouter.post('/invitations/:id/duplicate', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await ensureOwnedInvitation(String(req.params.id), req, res);
    if (!owned) return;
    const source = await prisma.event.findUniqueOrThrow({
      where: { id: owned.id },
      include: { scheduleItems: { orderBy: { sortOrder: 'asc' } } },
    });

    const newSlug = await generateUniqueInvitationSlug(`${source.slug}-copy`);
    const cloned = await prisma.event.create({
      data: {
        ownerId: req.user!.sub,
        slug: newSlug,
        categoryKey: source.categoryKey,
        subtype: source.subtype,
        status: 'DRAFT',
        visibility: source.visibility === 'PUBLIC' ? 'UNLISTED' : source.visibility,
        titleEn: source.titleEn ? `${source.titleEn} (Copy)` : 'Untitled Invitation (Copy)',
        subtitleEn: source.subtitleEn,
        descriptionEn: source.descriptionEn,
        welcomeMessageEn: source.welcomeMessageEn,
        thankYouMessageEn: source.thankYouMessageEn,
        hostNameEn: source.hostNameEn,
        categoryDataJson: source.categoryDataJson,
        startUtc: source.startUtc,
        endUtc: source.endUtc,
        displayTimezone: source.displayTimezone,
        venueName: source.venueName,
        venueAddress: source.venueAddress,
        venueMapsUrl: source.venueMapsUrl,
        isVirtual: source.isVirtual,
        contactLabel: source.contactLabel,
        contactPhoneE164: source.contactPhoneE164,
        contactPhoneApproved: false,
        contactEmail: source.contactEmail,
        rsvpCapacity: source.rsvpCapacity,
        allowGuestMessages: source.allowGuestMessages,
        allowConcierge: source.allowConcierge,
        themeKey: source.themeKey,
        themeOverridesJson: source.themeOverridesJson,
        sectionsJson: source.sectionsJson,
        reducedMotion: source.reducedMotion,
        defaultLocale: source.defaultLocale,
        enabledLocalesJson: source.enabledLocalesJson,
        preferredTone: source.preferredTone,
        scheduleItems: {
          create: source.scheduleItems.map((s) => ({
            titleEn: s.titleEn,
            descriptionEn: s.descriptionEn,
            startUtc: s.startUtc,
            endUtc: s.endUtc,
            venueName: s.venueName,
            dressCodeEn: s.dressCodeEn,
            mapsUrl: s.mapsUrl,
            sortOrder: s.sortOrder,
          })),
        },
      },
    });

    res.status(201).json({
      ok: true,
      data: { event: cloned, canonicalUrl: `${resolveBaseUrl(req)}/i/${cloned.slug}` },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1InvitationAuthRouter.post('/invitations/:id/archive', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await ensureOwnedInvitation(String(req.params.id), req, res);
    if (!owned) return;
    const archived = await prisma.event.update({
      where: { id: owned.id },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });
    res.json({ ok: true, data: { id: archived.id, status: archived.status }, error: null });
  } catch (err) {
    next(err);
  }
});

v1InvitationAuthRouter.post('/invitations/:id/translate', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await ensureOwnedInvitation(String(req.params.id), req, res);
    if (!owned) return;

    const targetLocale = typeof req.body?.locale === 'string' ? req.body.locale.trim() : '';
    const autoApprove = Boolean(req.body?.autoApprove);
    if (!targetLocale || targetLocale === 'en') {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'INVALID_LOCALE', message: 'Select a target non-English language to translate.' },
      });
    }

    const aiStatus = getAuraAiStatus();
    if (!aiStatus.geminiConfigured) {
      return void res.status(503).json({
        ok: false,
        data: null,
        error: {
          code: 'AI_UNAVAILABLE',
          message: 'Automatic translation requires GEMINI_API_KEY on this server. You can edit translations manually below.',
        },
      });
    }

    const full = await prisma.event.findUniqueOrThrow({
      where: { id: owned.id },
      include: { scheduleItems: true, participants: true, mediaAssets: true },
    });
    const fields = extractTranslatableSourceFields(full);
    if (fields.length === 0) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'EMPTY_SOURCE', message: 'Enter your English event title and details before translating.' },
      });
    }

    const translated = await translateEventFields({
      eventId: owned.id,
      userId: req.user!.sub,
      targetLocale,
      translationMode: 'NATIVE',
      tone: full.preferredTone || 'Friendly',
      categoryLabel: (await resolveCategoryDef(full.categoryKey)).label,
      fields,
      glossary: [],
    });

    const sourceByKey = new Map(fields.map((f) => [f.fieldKey, f.text]));

    for (const item of translated) {
      const sourceText = sourceByKey.get(item.fieldKey) || '';
      const shouldApprove = autoApprove && item.protectedIntact;
      await prisma.eventTranslation.upsert({
        where: { eventId_locale_fieldKey: { eventId: owned.id, locale: targetLocale, fieldKey: item.fieldKey } },
        create: {
          eventId: owned.id,
          locale: targetLocale,
          fieldKey: item.fieldKey,
          sourceText,
          generatedText: item.translatedText,
          approvedText: shouldApprove ? item.translatedText : null,
          status: shouldApprove ? 'APPROVED' : 'NEEDS_REVIEW',
          sourceRevision: full.sourceRevision,
          translationMode: 'NATIVE',
          tone: full.preferredTone || 'Friendly',
          approvedAt: shouldApprove ? new Date() : null,
        },
        update: {
          sourceText,
          generatedText: item.translatedText,
          ...(shouldApprove
            ? { approvedText: item.translatedText, status: 'APPROVED', approvedAt: new Date() }
            : { status: 'NEEDS_REVIEW' }),
          sourceRevision: full.sourceRevision,
          translationMode: 'NATIVE',
          tone: full.preferredTone || 'Friendly',
        },
      });
    }

    // Ensure locale is in enabledLocalesJson
    const locales = safeJsonParse<string[]>(full.enabledLocalesJson, ['en']);
    if (!locales.includes(targetLocale)) {
      locales.push(targetLocale);
      await prisma.event.update({
        where: { id: owned.id },
        data: { enabledLocalesJson: JSON.stringify(locales) },
      });
    }

    const rows = await prisma.eventTranslation.findMany({
      where: { eventId: owned.id, locale: targetLocale },
      orderBy: { fieldKey: 'asc' },
    });
    res.json({ ok: true, data: { locale: targetLocale, translations: rows }, error: null });
  } catch (err) {
    next(err);
  }
});

v1InvitationAuthRouter.post('/invitations/:id/publish', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await ensureOwnedInvitation(String(req.params.id), req, res);
    if (!owned) return;

    const full = await prisma.event.findUniqueOrThrow({
      where: { id: owned.id },
      include: {
        translations: true,
        scheduleItems: { orderBy: { sortOrder: 'asc' } },
      },
    });

    const readiness = evaluateEventReadiness(full);
    if (!readiness.ready) {
      return void res.status(400).json({
        ok: false,
        data: { readiness },
        error: {
          code: 'PUBLISH_BLOCKED',
          message: readiness.blockers[0] || 'Please fix required fields before publishing.',
        },
      });
    }

    // Double check explicit phone & maps validity before snapshot
    if (full.contactPhoneE164 && !isValidPhoneE164(full.contactPhoneE164)) {
      return void res.status(400).json({
        ok: false,
        data: { readiness },
        error: { code: 'INVALID_PHONE', message: 'Contact phone must be in international E.164 format (e.g. +919876543210).' },
      });
    }
    if (full.venueMapsUrl && !isValidHttpUrl(full.venueMapsUrl)) {
      return void res.status(400).json({
        ok: false,
        data: { readiness },
        error: { code: 'INVALID_URL', message: 'Google Maps URL must start with https://.' },
      });
    }

    const snapshot = await buildEventSnapshot(full.id);
    const nextRevision = full.publishedRevision + 1;

    await prisma.$transaction([
      prisma.event.update({
        where: { id: full.id },
        data: {
          status: 'PUBLISHED',
          publishedRevision: nextRevision,
          publishedSnapshotJson: JSON.stringify(snapshot),
          publishedAt: new Date(),
        },
      }),
      prisma.eventRevision.create({
        data: {
          eventId: full.id,
          revisionNum: nextRevision,
          snapshotJson: JSON.stringify(snapshot),
          publishedBy: req.user!.sub,
          note: 'Published via STARVNT INVITE',
        },
      }),
    ]);

    const baseUrl = resolveBaseUrl(req);
    const canonicalUrl = `${baseUrl}/i/${full.slug}`;
    res.json({
      ok: true,
      data: {
        id: full.id,
        slug: full.slug,
        status: 'PUBLISHED',
        visibility: full.visibility,
        publishedRevision: nextRevision,
        canonicalUrl,
        localeUrls: snapshot.enabledLocales.map((lc) => ({ locale: lc, url: `${baseUrl}/i/${full.slug}/${lc}` })),
        readiness,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1InvitationAuthRouter.post('/invitations/:id/unpublish', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await ensureOwnedInvitation(String(req.params.id), req, res);
    if (!owned) return;
    await prisma.event.update({
      where: { id: owned.id },
      data: { status: 'UNPUBLISHED' },
    });
    res.json({ ok: true, data: { id: owned.id, status: 'UNPUBLISHED' }, error: null });
  } catch (err) {
    next(err);
  }
});

v1InvitationAuthRouter.post('/media/upload-url', async (req: AuthenticatedRequest, res) => {
  const eventId = typeof req.body?.eventId === 'string' ? req.body.eventId.trim() : '';
  if (!eventId) {
    return void res.status(400).json({
      ok: false,
      data: null,
      error: { code: 'EVENT_ID_REQUIRED', message: 'eventId is required to request a media upload target.' },
    });
  }
  const owned = await ensureOwnedInvitation(eventId, req, res);
  if (!owned) return;
  res.json({
    ok: true,
    data: {
      method: 'POST',
      uploadUrl: `/api/v1/events/${encodeURIComponent(owned.id)}/media`,
      fieldName: 'file',
      maxBytes: 15 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'],
    },
    error: null,
  });
});
