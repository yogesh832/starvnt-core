import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import { z } from 'zod';
import { prisma } from '../db.ts';
import { hashIp, requireAuth, type AuthenticatedRequest } from '../authMiddleware.ts';
import { ALL_EVENT_SECTIONS } from '../eventCategories.ts';
import { EVENTVERSE_THEMES } from '../eventThemes.ts';
import { SUPPORTED_LOCALES, TRANSLATION_MODES, WRITING_TONES, getLocaleDef } from '../locales.ts';
import {
  extractEventFromNaturalEnglish,
  generateContextualCopy,
  getAuraAiStatus,
  scanInvitationDocument,
  translateEventFields,
} from '../auraAiService.ts';
import {
  buildEventSnapshot,
  evaluateEventReadiness,
  extractTranslatableSourceFields,
  getAllCategoriesWithCustom,
  resolveCategoryDef,
} from '../eventService.ts';
import { renderUniversalEventSsrHtml } from '../eventSsrService.ts';
import { getStorageAdapter, verifyMediaMagicBytes, ALLOWED_MEDIA_MIMES } from '../storageAdapter.ts';
import { resolveBaseUrl } from './studioRoutes.ts';
import { safeJsonParse } from '../validationService.ts';

function csvSafe(raw: unknown): string {
  const s = String(raw ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export const v1EventRouter = Router();
v1EventRouter.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function generateEventSlug(seed: string): string {
  const base = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return `${base || 'event'}-${crypto.randomBytes(3).toString('hex')}`;
}

async function getOwnedEventOr404(eventId: string, userId: string, isSuperAdmin: boolean) {
  return prisma.event.findFirst({
    where: isSuperAdmin ? { id: eventId, archivedAt: null } : { id: eventId, ownerId: userId, archivedAt: null },
  });
}

// ----------------------------------------------------------------------------
// 1. Platform Metadata (Categories, Themes, Locales, AI & Integration Status)
// ----------------------------------------------------------------------------
v1EventRouter.get('/meta', async (_req, res, next) => {
  try {
    const categories = await getAllCategoriesWithCustom();
    res.json({
      ok: true,
      data: {
        categories,
        sections: ALL_EVENT_SECTIONS,
        themes: EVENTVERSE_THEMES,
        locales: SUPPORTED_LOCALES,
        translationModes: TRANSLATION_MODES,
        writingTones: WRITING_TONES,
        ai: getAuraAiStatus(),
        integrations: {
          paymentsConfigured: Boolean(process.env.PAYMENT_PROVIDER && process.env.PAYMENT_SECRET_KEY),
          whatsappApiConfigured: Boolean(process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
          smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 2. Multi-Event Workspace List & Creation (Zero Fictional Data)
// ----------------------------------------------------------------------------
v1EventRouter.get('/events', async (req: AuthenticatedRequest, res, next) => {
  try {
    const events = await prisma.event.findMany({
      where: { ownerId: req.user!.sub, archivedAt: null },
      include: {
        _count: {
          select: {
            registrations: true,
            guests: true,
            translations: true,
            mediaAssets: true,
          },
        },
        analyticsDays: { select: { visits: true, checkIns: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const baseUrl = resolveBaseUrl(req);
    res.json({
      ok: true,
      data: {
        events: events.map((ev) => ({
          id: ev.id,
          slug: ev.slug,
          categoryKey: ev.categoryKey,
          status: ev.status,
          visibility: ev.visibility,
          titleEn: ev.titleEn,
          subtitleEn: ev.subtitleEn,
          startUtc: ev.startUtc?.toISOString() || null,
          venueName: ev.venueName,
          themeKey: ev.themeKey,
          defaultLocale: ev.defaultLocale,
          enabledLocales: safeJsonParse<string[]>(ev.enabledLocalesJson, ['en']),
          liveUrl: `${baseUrl}/e/${ev.slug}`,
          counts: ev._count,
          totalVisits: ev.analyticsDays.reduce((s, a) => s + a.visits, 0),
          totalCheckIns: ev.analyticsDays.reduce((s, a) => s + a.checkIns, 0),
          updatedAt: ev.updatedAt.toISOString(),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      categoryKey: z.string().trim().min(2).max(60).default('wedding'),
      titleEn: z.string().trim().max(160).default(''),
      subtitleEn: z.string().trim().max(240).default(''),
      descriptionEn: z.string().trim().max(4000).default(''),
      welcomeMessageEn: z.string().trim().max(2000).default(''),
      hostNameEn: z.string().trim().max(160).default(''),
      startUtc: z.string().datetime({ offset: true }).nullable().optional(),
      venueName: z.string().trim().max(180).default(''),
      venueAddress: z.string().trim().max(350).default(''),
      themeKey: z.string().trim().max(60).optional(),
      preferredTone: z.string().trim().max(40).optional(),
      enabledLocales: z.array(z.string().trim().min(2).max(10)).min(1).max(20).optional(),
      categoryData: z.record(z.string(), z.string()).optional(),
      scheduleItems: z
        .array(
          z.object({
            titleEn: z.string().trim().min(1).max(140),
            descriptionEn: z.string().trim().max(600).default(''),
            startIso: z.string().nullable().optional(),
            venueName: z.string().trim().max(160).default(''),
            dressCodeEn: z.string().trim().max(120).default(''),
          })
        )
        .optional(),
      desiredSlug: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
        .min(3)
        .max(64)
        .optional()
        .or(z.literal('')),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid event payload.' },
      });
    }

    const d = parsed.data;
    const cat = await resolveCategoryDef(d.categoryKey);
    const defaultTheme =
      d.themeKey && EVENTVERSE_THEMES.some((t) => t.key === d.themeKey)
        ? d.themeKey
        : EVENTVERSE_THEMES.find((t) => t.family === cat.defaultThemeFamily)?.key || 'royal-bengal';

    const slug = d.desiredSlug || generateEventSlug(d.titleEn || cat.key);
    const existing = await prisma.event.findUnique({ where: { slug } });
    if (existing) {
      return void res.status(409).json({
        ok: false,
        data: null,
        error: { code: 'SLUG_TAKEN', message: `Event URL "/e/${slug}" is already taken.` },
      });
    }

    const enabledLocales = Array.from(new Set(['en', ...(d.enabledLocales || [])]));
    const sections = cat.defaultSections.map((key) => ({ key, enabled: true }));

    const created = await prisma.event.create({
      data: {
        ownerId: req.user!.sub,
        slug,
        categoryKey: cat.key,
        titleEn: d.titleEn,
        subtitleEn: d.subtitleEn,
        descriptionEn: d.descriptionEn,
        welcomeMessageEn: d.welcomeMessageEn,
        hostNameEn: d.hostNameEn,
        startUtc: d.startUtc ? new Date(d.startUtc) : null,
        venueName: d.venueName,
        venueAddress: d.venueAddress,
        themeKey: defaultTheme,
        preferredTone: d.preferredTone || cat.defaultTone,
        defaultLocale: 'en',
        enabledLocalesJson: JSON.stringify(enabledLocales),
        sectionsJson: JSON.stringify(sections),
        categoryDataJson: JSON.stringify(d.categoryData || {}),
        ticketingEnabled: false,
      },
    });

    if (d.scheduleItems && d.scheduleItems.length > 0) {
      for (let i = 0; i < d.scheduleItems.length; i++) {
        const item = d.scheduleItems[i];
        const parsedDate = item.startIso && !Number.isNaN(Date.parse(item.startIso)) ? new Date(item.startIso) : null;
        await prisma.eventScheduleItem.create({
          data: {
            eventId: created.id,
            titleEn: item.titleEn,
            descriptionEn: item.descriptionEn || '',
            startUtc: parsedDate,
            venueName: item.venueName || '',
            dressCodeEn: item.dressCodeEn || '',
            sortOrder: i,
          },
        });
      }
    }

    res.status(201).json({ ok: true, data: { event: created }, error: null });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 3. Full Event Studio Workspace Fetch
// ----------------------------------------------------------------------------
v1EventRouter.get('/events/:eventId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!owned) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    }

    const event = await prisma.event.findUniqueOrThrow({
      where: { id: owned.id },
      include: {
        scheduleItems: { orderBy: { sortOrder: 'asc' } },
        participants: { orderBy: { sortOrder: 'asc' } },
        mediaAssets: { orderBy: { createdAt: 'desc' } },
        translations: { orderBy: [{ locale: 'asc' }, { fieldKey: 'asc' }] },
        glossaries: { orderBy: [{ locale: 'asc' }, { sourceTerm: 'asc' }] },
        revisions: { orderBy: { revisionNum: 'desc' }, take: 20 },
        guests: { orderBy: { createdAt: 'desc' } },
        ticketTypes: { orderBy: { createdAt: 'asc' } },
        registrations: { include: { ticketType: true }, orderBy: { createdAt: 'desc' } },
        guestMessages: { orderBy: { createdAt: 'desc' } },
        tasks: { orderBy: { createdAt: 'desc' } },
        budgetItems: { orderBy: { createdAt: 'desc' } },
        analyticsDays: { orderBy: { dayBucket: 'desc' }, take: 60 },
      },
    });

    const category = await resolveCategoryDef(event.categoryKey);
    const readiness = evaluateEventReadiness(event);
    const baseUrl = resolveBaseUrl(req);
    const enabledLocales = safeJsonParse<string[]>(event.enabledLocalesJson, ['en']);

    const confirmedHeadcount = event.registrations
      .filter((r) => r.attendanceStatus === 'ATTENDING')
      .reduce((sum, r) => sum + r.attendeeCount, 0);
    const checkedInCount = event.registrations.filter((r) => Boolean(r.checkedInAt)).length;
    const totalVisits = event.analyticsDays.reduce((s, d) => s + d.visits, 0);

    res.json({
      ok: true,
      data: {
        event: {
          ...event,
          accessPasswordHash: undefined,
          hasPassword: Boolean(event.accessPasswordHash),
          categoryData: safeJsonParse<Record<string, string>>(event.categoryDataJson, {}),
          themeOverrides: safeJsonParse<Record<string, string>>(event.themeOverridesJson, {}),
          sections: safeJsonParse<Array<{ key: string; enabled: boolean }>>(event.sectionsJson, []),
          enabledLocales,
        },
        category,
        readiness,
        liveUrl: `${baseUrl}/e/${event.slug}`,
        localizedUrls: enabledLocales.map((lc) => ({
          locale: lc,
          url: `${baseUrl}/e/${event.slug}/${lc}`,
        })),
        metrics: {
          totalRegistrations: event.registrations.length,
          confirmedHeadcount,
          checkedInCount,
          remainingCapacity: event.rsvpCapacity != null ? Math.max(0, event.rsvpCapacity - confirmedHeadcount) : null,
          totalVisits,
          totalBudgetEstimatedMinor: event.budgetItems.reduce((s, b) => s + b.estimatedMinor, 0),
          totalBudgetActualMinor: event.budgetItems.reduce((s, b) => s + b.actualMinor, 0),
          totalBudgetPaidMinor: event.budgetItems.reduce((s, b) => s + b.paidMinor, 0),
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 4. Canonical English Update + Incremental Translation Invalidation
// ----------------------------------------------------------------------------
v1EventRouter.patch('/events/:eventId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const existing = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!existing) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    }

    const schema = z.object({
      slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(3).max(64).optional(),
      titleEn: z.string().trim().max(180).optional(),
      subtitleEn: z.string().trim().max(260).optional(),
      descriptionEn: z.string().trim().max(10000).optional(),
      welcomeMessageEn: z.string().trim().max(4000).optional(),
      thankYouMessageEn: z.string().trim().max(4000).optional(),
      hostNameEn: z.string().trim().max(180).optional(),
      categoryData: z.record(z.string(), z.string()).optional(),
      startUtc: z.string().nullable().optional(),
      endUtc: z.string().nullable().optional(),
      displayTimezone: z.string().trim().max(64).optional(),
      venueName: z.string().trim().max(180).optional(),
      venueAddress: z.string().trim().max(500).optional(),
      venueMapsUrl: z.string().trim().max(1500).optional(),
      isVirtual: z.boolean().optional(),
      contactLabel: z.string().trim().max(120).optional(),
      contactPhoneE164: z.string().trim().max(24).nullable().optional(),
      contactPhoneApproved: z.boolean().optional(),
      contactEmail: z.string().trim().max(140).optional(),
      rsvpCapacity: z.number().int().min(1).max(1000000).nullable().optional(),
      allowGuestMessages: z.boolean().optional(),
      allowGuestUploads: z.boolean().optional(),
      allowConcierge: z.boolean().optional(),
      ticketingEnabled: z.boolean().optional(),
      currency: z.string().trim().min(3).max(6).optional(),
      themeKey: z.string().trim().max(60).optional(),
      themeOverrides: z.record(z.string(), z.string()).optional(),
      sections: z.array(z.object({ key: z.string(), enabled: z.boolean() })).optional(),
      coverMediaId: z.string().nullable().optional(),
      defaultLocale: z.string().trim().min(2).max(10).optional(),
      enabledLocales: z.array(z.string().trim().min(2).max(10)).min(1).max(25).optional(),
      preferredTone: z.string().trim().max(40).optional(),
      visibility: z.enum(['PUBLIC', 'UNLISTED', 'PASSWORD_PROTECTED', 'PRIVATE']).optional(),
      accessPassword: z.string().min(4).max(80).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid event update.' },
      });
    }
    const d = parsed.data;

    if (d.slug && d.slug !== existing.slug) {
      const taken = await prisma.event.findUnique({ where: { slug: d.slug } });
      if (taken) {
        return void res.status(409).json({
          ok: false,
          data: null,
          error: { code: 'SLUG_TAKEN', message: `Slug "/i/${d.slug}" is already in use.` },
        });
      }
      if (existing.status === 'PUBLISHED' || existing.publishedRevision > 0) {
        await prisma.eventSlugRedirect.upsert({
          where: { oldSlug: existing.slug },
          create: { oldSlug: existing.slug, eventId: existing.id },
          update: { eventId: existing.id },
        });
      }
      await prisma.eventSlugRedirect.deleteMany({ where: { oldSlug: d.slug, eventId: existing.id } });
    }

    // Detect exactly which English source fields changed for incremental translation invalidation
    const changedFieldKeys: string[] = [];
    if (d.titleEn !== undefined && d.titleEn !== existing.titleEn) changedFieldKeys.push('title');
    if (d.subtitleEn !== undefined && d.subtitleEn !== existing.subtitleEn) changedFieldKeys.push('subtitle');
    if (d.descriptionEn !== undefined && d.descriptionEn !== existing.descriptionEn) changedFieldKeys.push('description');
    if (d.welcomeMessageEn !== undefined && d.welcomeMessageEn !== existing.welcomeMessageEn) changedFieldKeys.push('welcomeMessage');
    if (d.thankYouMessageEn !== undefined && d.thankYouMessageEn !== existing.thankYouMessageEn) changedFieldKeys.push('thankYouMessage');
    if (d.hostNameEn !== undefined && d.hostNameEn !== existing.hostNameEn) changedFieldKeys.push('hostName');

    const prevCatData = safeJsonParse<Record<string, string>>(existing.categoryDataJson, {});
    if (d.categoryData) {
      const allKeys = new Set([...Object.keys(prevCatData), ...Object.keys(d.categoryData)]);
      for (const k of allKeys) {
        if ((prevCatData[k] || '') !== (d.categoryData[k] || '')) {
          changedFieldKeys.push(`cat.${k}`);
        }
      }
    }

    const updateData: Record<string, unknown> = {};
    if (d.slug !== undefined) updateData.slug = d.slug;
    if (d.titleEn !== undefined) updateData.titleEn = d.titleEn;
    if (d.subtitleEn !== undefined) updateData.subtitleEn = d.subtitleEn;
    if (d.descriptionEn !== undefined) updateData.descriptionEn = d.descriptionEn;
    if (d.welcomeMessageEn !== undefined) updateData.welcomeMessageEn = d.welcomeMessageEn;
    if (d.thankYouMessageEn !== undefined) updateData.thankYouMessageEn = d.thankYouMessageEn;
    if (d.hostNameEn !== undefined) updateData.hostNameEn = d.hostNameEn;
    if (d.categoryData !== undefined) updateData.categoryDataJson = JSON.stringify(d.categoryData);
    if (d.startUtc !== undefined) updateData.startUtc = d.startUtc ? new Date(d.startUtc) : null;
    if (d.endUtc !== undefined) updateData.endUtc = d.endUtc ? new Date(d.endUtc) : null;
    if (d.displayTimezone !== undefined) updateData.displayTimezone = d.displayTimezone;
    if (d.venueName !== undefined) updateData.venueName = d.venueName;
    if (d.venueAddress !== undefined) updateData.venueAddress = d.venueAddress;
    if (d.venueMapsUrl !== undefined) updateData.venueMapsUrl = d.venueMapsUrl;
    if (d.isVirtual !== undefined) updateData.isVirtual = d.isVirtual;
    if (d.contactLabel !== undefined) updateData.contactLabel = d.contactLabel;
    if (d.contactPhoneE164 !== undefined) updateData.contactPhoneE164 = d.contactPhoneE164 || null;
    if (d.contactPhoneApproved !== undefined) updateData.contactPhoneApproved = d.contactPhoneApproved;
    if (d.contactEmail !== undefined) updateData.contactEmail = d.contactEmail;
    if (d.rsvpCapacity !== undefined) updateData.rsvpCapacity = d.rsvpCapacity;
    if (d.allowGuestMessages !== undefined) updateData.allowGuestMessages = d.allowGuestMessages;
    if (d.allowGuestUploads !== undefined) updateData.allowGuestUploads = d.allowGuestUploads;
    if (d.allowConcierge !== undefined) updateData.allowConcierge = d.allowConcierge;
    if (d.ticketingEnabled !== undefined) updateData.ticketingEnabled = d.ticketingEnabled;
    if (d.currency !== undefined) updateData.currency = d.currency;
    if (d.themeKey !== undefined) updateData.themeKey = d.themeKey;
    if (d.themeOverrides !== undefined) updateData.themeOverridesJson = JSON.stringify(d.themeOverrides);
    if (d.sections !== undefined) updateData.sectionsJson = JSON.stringify(d.sections);
    if (d.coverMediaId !== undefined) updateData.coverMediaId = d.coverMediaId;
    if (d.defaultLocale !== undefined) updateData.defaultLocale = d.defaultLocale;
    if (d.enabledLocales !== undefined) {
      updateData.enabledLocalesJson = JSON.stringify(Array.from(new Set(['en', ...d.enabledLocales])));
    }
    if (d.preferredTone !== undefined) updateData.preferredTone = d.preferredTone;
    if (d.visibility !== undefined) updateData.visibility = d.visibility;
    if (d.accessPassword) updateData.accessPasswordHash = await bcrypt.hash(d.accessPassword, 10);

    if (changedFieldKeys.length > 0) {
      updateData.sourceRevision = existing.sourceRevision + 1;
    }

    const updated = await prisma.event.update({
      where: { id: existing.id },
      data: updateData,
    });

    // Incremental invalidation: mark ONLY changed field keys OUTDATED; preserve untouched translations
    if (changedFieldKeys.length > 0) {
      await prisma.eventTranslation.updateMany({
        where: { eventId: existing.id, fieldKey: { in: changedFieldKeys } },
        data: { status: 'OUTDATED' },
      });
    }

    res.json({
      ok: true,
      data: {
        event: updated,
        outdatedFieldKeys: changedFieldKeys,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const existing = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!existing) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    }
    const assets = await prisma.eventMediaAsset.findMany({
      where: { eventId: existing.id },
      select: { storageKey: true },
    });
    const adapter = getStorageAdapter();
    for (const a of assets) {
      await adapter.deleteFile(a.storageKey);
    }
    await prisma.event.delete({ where: { id: existing.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 5. Schedule Items & Participants CRUD
// ----------------------------------------------------------------------------
v1EventRouter.post('/events/:eventId/schedule', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const schema = z.object({
      titleEn: z.string().trim().min(1).max(160),
      descriptionEn: z.string().trim().max(1000).default(''),
      startUtc: z.string().nullable().optional(),
      endUtc: z.string().nullable().optional(),
      venueName: z.string().trim().max(160).default(''),
      dressCodeEn: z.string().trim().max(120).default(''),
      mapsUrl: z.string().trim().max(400).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid schedule item.' } });
    }
    const count = await prisma.eventScheduleItem.count({ where: { eventId: ev.id } });
    const item = await prisma.eventScheduleItem.create({
      data: {
        eventId: ev.id,
        titleEn: parsed.data.titleEn,
        descriptionEn: parsed.data.descriptionEn,
        startUtc: parsed.data.startUtc ? new Date(parsed.data.startUtc) : null,
        endUtc: parsed.data.endUtc ? new Date(parsed.data.endUtc) : null,
        venueName: parsed.data.venueName,
        dressCodeEn: parsed.data.dressCodeEn,
        mapsUrl: parsed.data.mapsUrl,
        sortOrder: count,
      },
    });
    res.status(201).json({ ok: true, data: { item }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId/schedule/:itemId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    await prisma.eventScheduleItem.deleteMany({ where: { id: req.params.itemId, eventId: ev.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events/:eventId/participants', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const schema = z.object({
      roleType: z.enum(['SPEAKER', 'ARTIST', 'HOST', 'SPONSOR', 'PARTNER']).default('SPEAKER'),
      name: z.string().trim().min(1).max(140),
      designationEn: z.string().trim().max(180).default(''),
      bioEn: z.string().trim().max(1000).default(''),
      mediaAssetId: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid participant.' } });
    }
    const count = await prisma.eventParticipant.count({ where: { eventId: ev.id } });
    const participant = await prisma.eventParticipant.create({
      data: {
        eventId: ev.id,
        roleType: parsed.data.roleType,
        name: parsed.data.name,
        designationEn: parsed.data.designationEn,
        bioEn: parsed.data.bioEn,
        mediaAssetId: parsed.data.mediaAssetId || null,
        sortOrder: count,
      },
    });
    res.status(201).json({ ok: true, data: { participant }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId/participants/:participantId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    await prisma.eventParticipant.deleteMany({ where: { id: req.params.participantId, eventId: ev.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 6. Real Event Media Upload, Focal Point & Deletion
// ----------------------------------------------------------------------------
v1EventRouter.post('/events/:eventId/media', upload.single('file'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    if (!req.file) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'NO_FILE', message: 'Select a media file to upload.' } });
    }

    const spec = ALLOWED_MEDIA_MIMES[req.file.mimetype];
    if (!spec || !verifyMediaMagicBytes(req.file.buffer, req.file.mimetype)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_MEDIA', message: 'Unsupported or invalid media file signature.' } });
    }

    const adapter = getStorageAdapter();
    const saved = await adapter.saveFile({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
      weddingId: `ev_${ev.id}`,
    });

    const category = String(req.body?.category || 'GALLERY').toUpperCase();
    const captionEn = String(req.body?.captionEn || '').trim().slice(0, 300);
    const isPrivate = req.body?.isPrivate === 'true' || req.body?.isPrivate === true;

    const asset = await prisma.eventMediaAsset.create({
      data: {
        eventId: ev.id,
        uploadedById: req.user!.sub,
        category,
        url: saved.url,
        storageKey: saved.storageKey,
        originalName: req.file.originalname.slice(0, 180),
        mimeType: req.file.mimetype,
        sizeBytes: saved.sizeBytes,
        captionEn,
        isPrivate,
        storageProvider: saved.storageProvider,
      },
    });

    if (category === 'COVER') {
      await prisma.event.update({ where: { id: ev.id }, data: { coverMediaId: asset.id } });
    }

    res.status(201).json({ ok: true, data: { asset }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.patch('/events/:eventId/media/:mediaId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const asset = await prisma.eventMediaAsset.findFirst({ where: { id: req.params.mediaId, eventId: ev.id } });
    if (!asset) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Media not found.' } });

    const updated = await prisma.eventMediaAsset.update({
      where: { id: asset.id },
      data: {
        ...(typeof req.body?.focalX === 'number' ? { focalX: Math.min(100, Math.max(0, req.body.focalX)) } : {}),
        ...(typeof req.body?.focalY === 'number' ? { focalY: Math.min(100, Math.max(0, req.body.focalY)) } : {}),
        ...(typeof req.body?.captionEn === 'string' ? { captionEn: req.body.captionEn.trim().slice(0, 300) } : {}),
        ...(typeof req.body?.isPrivate === 'boolean' ? { isPrivate: req.body.isPrivate } : {}),
      },
    });
    if (req.body?.setAsCover === true) {
      await prisma.event.update({ where: { id: ev.id }, data: { coverMediaId: asset.id } });
    }
    res.json({ ok: true, data: { asset: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId/media/:mediaId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    const asset = await prisma.eventMediaAsset.findFirst({ where: { id: req.params.mediaId, eventId: ev.id } });
    if (!asset) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Media not found.' } });

    await getStorageAdapter().deleteFile(asset.storageKey);
    await prisma.eventMediaAsset.delete({ where: { id: asset.id } });
    if (ev.coverMediaId === asset.id) {
      await prisma.event.update({ where: { id: ev.id }, data: { coverMediaId: null } });
    }
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 7. Aura+ AI Endpoints (Conversational Extract, Vision Scanner, Translate, Copy)
// ----------------------------------------------------------------------------
v1EventRouter.post('/ai/extract-event', async (req: AuthenticatedRequest, res) => {
  try {
    const description = String(req.body?.description || '').trim();
    if (description.length < 10) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Describe your event in at least 10 characters of English.' },
      });
    }
    const extracted = await extractEventFromNaturalEnglish({
      description,
      userId: req.user!.sub,
    });
    res.json({ ok: true, data: { extracted }, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Aura+ extraction failed.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(status).json({ ok: false, data: null, error: { code: 'AURA_AI_ERROR', message } });
  }
});

v1EventRouter.post('/ai/scan-document', upload.single('file'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.file) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'NO_FILE', message: 'Upload an invitation card or poster image.' } });
    }
    const spec = ALLOWED_MEDIA_MIMES[req.file.mimetype];
    if (!spec || spec.kind !== 'image' || !verifyMediaMagicBytes(req.file.buffer, req.file.mimetype)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_IMAGE', message: 'Upload a valid JPG, PNG, or WebP image.' } });
    }
    const extracted = await scanInvitationDocument({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      userId: req.user!.sub,
    });
    res.json({ ok: true, data: { extracted }, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Document scan failed.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(status).json({ ok: false, data: null, error: { code: 'AURA_SCAN_ERROR', message } });
  }
});

v1EventRouter.post('/ai/translate', async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      eventId: z.string().min(4),
      targetLocale: z.string().trim().min(2).max(10),
      translationMode: z.enum(['ACCURATE', 'NATIVE', 'CREATIVE', 'BILINGUAL']).default('NATIVE'),
      tone: z.string().trim().max(40).default('Royal'),
      forceFieldKey: z.string().trim().max(120).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid translation request.' } });
    }
    const { eventId, targetLocale, translationMode, tone, forceFieldKey } = parsed.data;
    if (targetLocale === 'en') {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_LOCALE', message: 'English is the canonical source language.' } });
    }

    const owned = await getOwnedEventOr404(eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!owned) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const event = await prisma.event.findUniqueOrThrow({
      where: { id: owned.id },
      include: { scheduleItems: true, participants: true, mediaAssets: true, translations: { where: { locale: targetLocale } }, glossaries: { where: { locale: targetLocale } } },
    });

    const category = await resolveCategoryDef(event.categoryKey);
    const allSourceFields = extractTranslatableSourceFields(event);
    const existingByKey = new Map(event.translations.map((t) => [t.fieldKey, t]));

    // Preserve manual edits unless owner explicitly clicked Regenerate for that specific forceFieldKey
    const fieldsToTranslate = allSourceFields.filter((f) => {
      if (forceFieldKey) return f.fieldKey === forceFieldKey;
      const ex = existingByKey.get(f.fieldKey);
      if (ex && ex.isManualEdit) return false;
      return true;
    });

    if (fieldsToTranslate.length === 0) {
      return void res.json({
        ok: true,
        data: { translatedCount: 0, skippedManualCount: allSourceFields.length, locale: targetLocale },
        error: null,
      });
    }

    // Call Aura+ Gemini translation — if this fails, we throw BEFORE touching DB so previously approved translations remain untouched!
    const aiResults = await translateEventFields({
      eventId: event.id,
      userId: req.user!.sub,
      targetLocale,
      translationMode,
      tone,
      categoryLabel: category.label,
      fields: fieldsToTranslate,
      glossary: event.glossaries.map((g) => ({ sourceTerm: g.sourceTerm, approvedSpelling: g.approvedSpelling })),
    });

    const sourceMap = new Map(fieldsToTranslate.map((f) => [f.fieldKey, f.text]));
    const updatedRows = [];
    for (const item of aiResults) {
      const src = sourceMap.get(item.fieldKey) || '';
      const row = await prisma.eventTranslation.upsert({
        where: { eventId_locale_fieldKey: { eventId: event.id, locale: targetLocale, fieldKey: item.fieldKey } },
        create: {
          eventId: event.id,
          locale: targetLocale,
          fieldKey: item.fieldKey,
          sourceRevision: event.sourceRevision,
          sourceText: src,
          generatedText: item.translatedText,
          translationMode,
          tone,
          status: item.protectedIntact ? 'GENERATED' : 'NEEDS_REVIEW',
          isManualEdit: false,
        },
        update: {
          sourceRevision: event.sourceRevision,
          sourceText: src,
          generatedText: item.translatedText,
          translationMode,
          tone,
          status: item.protectedIntact ? 'GENERATED' : 'NEEDS_REVIEW',
          isManualEdit: false,
        },
      });
      updatedRows.push(row);
    }

    // Ensure locale is listed in enabledLocalesJson
    const enabled = safeJsonParse<string[]>(event.enabledLocalesJson, ['en']);
    if (!enabled.includes(targetLocale)) {
      await prisma.event.update({
        where: { id: event.id },
        data: { enabledLocalesJson: JSON.stringify([...enabled, targetLocale]) },
      });
    }

    res.json({
      ok: true,
      data: {
        locale: targetLocale,
        translatedCount: updatedRows.length,
        skippedManualCount: allSourceFields.length - fieldsToTranslate.length,
        translations: updatedRows,
      },
      error: null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Translation failed.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(status).json({ ok: false, data: null, error: { code: 'AURA_TRANSLATE_ERROR', message } });
  }
});

v1EventRouter.post('/ai/generate-content', async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      eventId: z.string().min(4),
      action: z.enum(['IMPROVE_INVITATION', 'WHATSAPP_INVITE', 'EMAIL_INVITE', 'THANK_YOU', 'SUMMARIZE_RSVPS']),
      tone: z.string().trim().max(40).default('Royal'),
      targetLocale: z.string().trim().max(10).default('en'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Invalid copy assist request.' } });
    }

    const owned = await getOwnedEventOr404(parsed.data.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!owned) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const regs = await prisma.eventRegistration.findMany({ where: { eventId: owned.id } });
    const baseUrl = resolveBaseUrl(req);
    const contextObj = {
      title: owned.titleEn,
      subtitle: owned.subtitleEn,
      hostName: owned.hostNameEn,
      welcomeMessage: owned.welcomeMessageEn,
      description: owned.descriptionEn,
      startUtc: owned.startUtc?.toISOString() || null,
      venueName: owned.venueName,
      venueAddress: owned.venueAddress,
      liveUrl: `${baseUrl}/e/${owned.slug}`,
      rsvpSummary: {
        totalResponses: regs.length,
        attendingHeadcount: regs.filter((r) => r.attendanceStatus === 'ATTENDING').reduce((s, r) => s + r.attendeeCount, 0),
        declinedCount: regs.filter((r) => r.attendanceStatus === 'DECLINED').length,
        dietaryNotes: regs.map((r) => r.dietaryPreferences).filter(Boolean).slice(0, 20),
      },
    };

    const result = await generateContextualCopy({
      eventId: owned.id,
      userId: req.user!.sub,
      action: parsed.data.action,
      tone: parsed.data.tone,
      targetLocale: parsed.data.targetLocale,
      contextJson: JSON.stringify(contextObj),
    });

    res.json({ ok: true, data: result, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Aura+ copy generation failed.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(status).json({ ok: false, data: null, error: { code: 'AURA_COPY_ERROR', message } });
  }
});

// ----------------------------------------------------------------------------
// 8. Translation Manual Edit, Approval & Proper-Name Glossary Locking
// ----------------------------------------------------------------------------
v1EventRouter.patch('/events/:eventId/translations/:translationId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const tr = await prisma.eventTranslation.findFirst({ where: { id: req.params.translationId, eventId: ev.id } });
    if (!tr) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Translation row not found.' } });

    const approvedText = String(req.body?.approvedText ?? '').trim();
    if (!approvedText) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Translated text cannot be empty.' } });
    }
    const isManualEdit = req.body?.isManualEdit !== undefined ? Boolean(req.body.isManualEdit) : approvedText !== tr.generatedText;

    const updated = await prisma.eventTranslation.update({
      where: { id: tr.id },
      data: {
        approvedText,
        isManualEdit,
        status: 'APPROVED',
        approvedAt: new Date(),
      },
    });
    res.json({ ok: true, data: { translation: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// Allow creating or upserting a manual translation directly (works even without AI or for owner authoring)
v1EventRouter.post('/events/:eventId/translations/manual', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const schema = z.object({
      locale: z.string().trim().min(2).max(10),
      fieldKey: z.string().trim().min(1).max(120),
      sourceText: z.string().max(5000).default(''),
      approvedText: z.string().trim().min(1).max(5000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid manual translation.' } });
    }

    const row = await prisma.eventTranslation.upsert({
      where: {
        eventId_locale_fieldKey: {
          eventId: ev.id,
          locale: parsed.data.locale,
          fieldKey: parsed.data.fieldKey,
        },
      },
      create: {
        eventId: ev.id,
        locale: parsed.data.locale,
        fieldKey: parsed.data.fieldKey,
        sourceRevision: ev.sourceRevision,
        sourceText: parsed.data.sourceText,
        generatedText: parsed.data.approvedText,
        approvedText: parsed.data.approvedText,
        status: 'APPROVED',
        isManualEdit: true,
        approvedAt: new Date(),
      },
      update: {
        sourceRevision: ev.sourceRevision,
        sourceText: parsed.data.sourceText,
        approvedText: parsed.data.approvedText,
        status: 'APPROVED',
        isManualEdit: true,
        approvedAt: new Date(),
      },
    });

    const enabled = safeJsonParse<string[]>(ev.enabledLocalesJson, ['en']);
    if (!enabled.includes(parsed.data.locale)) {
      await prisma.event.update({
        where: { id: ev.id },
        data: { enabledLocalesJson: JSON.stringify([...enabled, parsed.data.locale]) },
      });
    }

    res.status(201).json({ ok: true, data: { translation: row }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events/:eventId/translations/approve', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const locale = String(req.body?.locale || '').trim();
    if (!locale) return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Locale required.' } });

    const rows = await prisma.eventTranslation.findMany({
      where: { eventId: ev.id, locale, status: { in: ['GENERATED', 'NEEDS_REVIEW', 'OUTDATED'] } },
    });

    let approvedCount = 0;
    for (const r of rows) {
      const text = r.approvedText || r.generatedText;
      if (!text.trim()) continue;
      await prisma.eventTranslation.update({
        where: { id: r.id },
        data: { approvedText: text, status: 'APPROVED', approvedAt: new Date() },
      });
      approvedCount++;
    }
    res.json({ ok: true, data: { approvedCount, locale }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events/:eventId/glossary', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const schema = z.object({
      locale: z.string().trim().min(2).max(10),
      sourceTerm: z.string().trim().min(1).max(120),
      approvedSpelling: z.string().trim().min(1).max(160),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid glossary entry.' } });
    }

    const entry = await prisma.eventGlossary.upsert({
      where: {
        eventId_locale_sourceTerm: {
          eventId: ev.id,
          locale: parsed.data.locale,
          sourceTerm: parsed.data.sourceTerm,
        },
      },
      create: {
        eventId: ev.id,
        locale: parsed.data.locale,
        sourceTerm: parsed.data.sourceTerm,
        approvedSpelling: parsed.data.approvedSpelling,
      },
      update: { approvedSpelling: parsed.data.approvedSpelling },
    });
    res.status(201).json({ ok: true, data: { entry }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId/glossary/:glossaryId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    await prisma.eventGlossary.deleteMany({ where: { id: req.params.glossaryId, eventId: ev.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 9. Live Preview, Atomic Snapshot Publish, Unpublish, Rollback & QR
// ----------------------------------------------------------------------------
v1EventRouter.get('/events/:eventId/preview-html', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).send('Event not found');

    const locale = String(req.query.locale || ev.defaultLocale || 'en');
    const snapshot = await buildEventSnapshot(ev.id, { includeDraftTranslations: true });
    const baseUrl = resolveBaseUrl(req);
    const html = renderUniversalEventSsrHtml({
      snapshot,
      locale,
      baseUrl,
      isPreview: true,
      confirmedHeadcount: 0,
      approvedMessages: [],
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(html);
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events/:eventId/publish', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!owned) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const event = await prisma.event.findUniqueOrThrow({
      where: { id: owned.id },
      include: { translations: true },
    });

    const readiness = evaluateEventReadiness(event);
    if (!readiness.ready) {
      return void res.status(422).json({
        ok: false,
        data: { readiness },
        error: { code: 'NOT_READY_TO_PUBLISH', message: readiness.blockers.join(' ') },
      });
    }

    const snapshot = await buildEventSnapshot(event.id, { includeDraftTranslations: false });
    const nextRevision = event.publishedRevision + 1;
    const snapshotJson = JSON.stringify(snapshot);
    const note = String(req.body?.note || `Published revision v${nextRevision}`).slice(0, 200);

    await prisma.$transaction([
      prisma.event.update({
        where: { id: event.id },
        data: {
          status: 'PUBLISHED',
          publishedRevision: nextRevision,
          publishedSnapshotJson: snapshotJson,
          publishedAt: new Date(),
        },
      }),
      prisma.eventRevision.create({
        data: {
          eventId: event.id,
          revisionNum: nextRevision,
          snapshotJson,
          publishedBy: req.user!.sub,
          note,
        },
      }),
    ]);

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'EVENT_PUBLISHED',
        metadataJson: JSON.stringify({ eventId: event.id, slug: event.slug, revision: nextRevision }),
        ipHash: hashIp(req),
      },
    });

    const baseUrl = resolveBaseUrl(req);
    res.json({
      ok: true,
      data: {
        status: 'PUBLISHED',
        publishedRevision: nextRevision,
        liveUrl: `${baseUrl}/e/${event.slug}`,
        warnings: readiness.warnings,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events/:eventId/unpublish', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!owned) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    await prisma.event.update({ where: { id: owned.id }, data: { status: 'UNPUBLISHED' } });
    res.json({ ok: true, data: { status: 'UNPUBLISHED' }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events/:eventId/rollback', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!owned) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const revisionId = String(req.body?.revisionId || '').trim();
    const rev = await prisma.eventRevision.findFirst({ where: { id: revisionId, eventId: owned.id } });
    if (!rev) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'REVISION_NOT_FOUND', message: 'Revision snapshot not found.' } });
    }

    await prisma.event.update({
      where: { id: owned.id },
      data: {
        status: 'PUBLISHED',
        publishedRevision: rev.revisionNum,
        publishedSnapshotJson: rev.snapshotJson,
        publishedAt: new Date(),
      },
    });

    res.json({ ok: true, data: { rolledBackToRevision: rev.revisionNum }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.get('/events/:eventId/qr', async (req: AuthenticatedRequest, res, next) => {
  try {
    const owned = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!owned) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const locale = typeof req.query.locale === 'string' && req.query.locale ? `/${encodeURIComponent(req.query.locale)}` : '';
    const liveUrl = `${resolveBaseUrl(req)}/e/${owned.slug}${locale}?src=qr`;
    const [svg, pngDataUrl] = await Promise.all([
      QRCode.toString(liveUrl, { type: 'svg', margin: 2, color: { dark: '#0A0A0F', light: '#FFFFFF' } }),
      QRCode.toDataURL(liveUrl, { width: 512, margin: 2 }),
    ]);
    res.json({ ok: true, data: { liveUrl, svg, pngDataUrl }, error: null });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 10. GuestVerse Personalized Opaque Invites, Ticket Tiers & Atomic QR Check-In
// ----------------------------------------------------------------------------
v1EventRouter.post('/events/:eventId/guests', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const schema = z.object({
      fullName: z.string().trim().min(2).max(120),
      email: z.string().trim().email().optional().or(z.literal('')),
      phoneE164: z.string().trim().max(24).optional().or(z.literal('')),
      guestGroup: z.enum(['FAMILY', 'FRIENDS', 'VIP', 'DELEGATE', 'SPEAKER', 'SPONSOR', 'MEDIA', 'STAFF', 'GENERAL']).default('FAMILY'),
      preferredLocale: z.string().trim().min(2).max(10).default('en'),
      maxPartySize: z.number().int().min(1).max(30).default(2),
      allowedScheduleIds: z.array(z.string()).default([]),
      seatingLabel: z.string().trim().max(80).default(''),
      hotelInfo: z.string().trim().max(240).default(''),
      travelInfo: z.string().trim().max(240).default(''),
      notes: z.string().trim().max(300).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid guest details.' } });
    }

    const inviteToken = crypto.randomBytes(16).toString('hex');
    const guest = await prisma.eventGuest.create({
      data: {
        eventId: ev.id,
        fullName: parsed.data.fullName,
        email: parsed.data.email || null,
        phoneE164: parsed.data.phoneE164 || null,
        guestGroup: parsed.data.guestGroup,
        preferredLocale: parsed.data.preferredLocale,
        maxPartySize: parsed.data.maxPartySize,
        allowedScheduleIdsJson: JSON.stringify(parsed.data.allowedScheduleIds),
        inviteToken,
        seatingLabel: parsed.data.seatingLabel,
        hotelInfo: parsed.data.hotelInfo,
        travelInfo: parsed.data.travelInfo,
        notes: parsed.data.notes,
      },
    });

    const inviteUrl = `${resolveBaseUrl(req)}/e/${ev.slug}?invite=${inviteToken}`;
    res.status(201).json({ ok: true, data: { guest, inviteUrl }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId/guests/:guestId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    await prisma.eventGuest.deleteMany({ where: { id: req.params.guestId, eventId: ev.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events/:eventId/tickets', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const schema = z.object({
      name: z.string().trim().min(2).max(100),
      description: z.string().trim().max(300).default(''),
      priceMinorUnits: z.number().int().min(0).max(100000000).default(0),
      currency: z.string().trim().min(3).max(6).default(ev.currency || 'INR'),
      capacity: z.number().int().min(1).max(1000000).default(100),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid ticket tier.' } });
    }

    const ticket = await prisma.eventTicketType.create({
      data: {
        eventId: ev.id,
        name: parsed.data.name,
        description: parsed.data.description,
        priceMinorUnits: parsed.data.priceMinorUnits,
        currency: parsed.data.currency,
        capacity: parsed.data.capacity,
      },
    });
    res.status(201).json({
      ok: true,
      data: {
        ticket,
        paymentNote:
          parsed.data.priceMinorUnits > 0 && !process.env.PAYMENT_PROVIDER
            ? 'Paid checkout requires PAYMENT_PROVIDER and PAYMENT_SECRET_KEY; until configured, paid passes register as pending payment verification.'
            : null,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId/tickets/:ticketId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    await prisma.eventTicketType.deleteMany({ where: { id: req.params.ticketId, eventId: ev.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// Atomic QR / Pass Code Check-In with Strict Duplicate Scan Rejection (409)
v1EventRouter.post('/events/:eventId/check-in', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const rawCode = String(req.body?.checkInToken || req.body?.registrationId || '').trim();
    if (!rawCode) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'MISSING_CODE', message: 'Provide a Pass Code or Registration ID.' } });
    }

    const reg = await prisma.eventRegistration.findFirst({
      where: {
        eventId: ev.id,
        OR: [{ checkInToken: rawCode }, { id: rawCode }, { checkInToken: { startsWith: rawCode } }],
      },
    });

    if (!reg) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'PASS_NOT_FOUND', message: 'No matching guest pass found for this event.' } });
    }

    const now = new Date();
    const atomic = await prisma.eventRegistration.updateMany({
      where: { id: reg.id, eventId: ev.id, checkedInAt: null },
      data: { checkedInAt: now, checkedInById: req.user!.sub },
    });

    if (atomic.count === 0) {
      return void res.status(409).json({
        ok: false,
        data: { guestName: reg.guestName, checkedInAt: reg.checkedInAt?.toISOString() },
        error: {
          code: 'ALREADY_CHECKED_IN',
          message: `${reg.guestName} was already checked in at ${reg.checkedInAt?.toISOString() || 'earlier'}. Duplicate pass scan rejected.`,
        },
      });
    }

    const dayBucket = now.toISOString().slice(0, 10);
    await prisma.eventAnalyticsDay.upsert({
      where: { eventId_dayBucket_locale: { eventId: ev.id, dayBucket, locale: reg.submittedLocale || 'en' } },
      create: { eventId: ev.id, dayBucket, locale: reg.submittedLocale || 'en', checkIns: 1 },
      update: { checkIns: { increment: 1 } },
    });

    res.json({
      ok: true,
      data: {
        checkedIn: true,
        guestName: reg.guestName,
        attendeeCount: reg.attendeeCount,
        checkedInAt: now.toISOString(),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ----------------------------------------------------------------------------
// 11. Guestbook Moderation, Planning Tasks, Budget Tracker & CSV Export
// ----------------------------------------------------------------------------
v1EventRouter.patch('/events/:eventId/messages/:msgId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const status = String(req.body?.status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_STATUS', message: 'Invalid status.' } });
    }
    await prisma.eventGuestMessage.updateMany({ where: { id: req.params.msgId, eventId: ev.id }, data: { status } });
    res.json({ ok: true, data: { status }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId/messages/:msgId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    await prisma.eventGuestMessage.deleteMany({ where: { id: req.params.msgId, eventId: ev.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events/:eventId/tasks', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const schema = z.object({
      title: z.string().trim().min(2).max(180),
      assignee: z.string().trim().max(100).default(''),
      dueDateUtc: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid task.' } });
    }
    const task = await prisma.eventTask.create({
      data: {
        eventId: ev.id,
        title: parsed.data.title,
        assignee: parsed.data.assignee,
        dueDateUtc: parsed.data.dueDateUtc ? new Date(parsed.data.dueDateUtc) : null,
      },
    });
    res.status(201).json({ ok: true, data: { task }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.patch('/events/:eventId/tasks/:taskId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    const status = String(req.body?.status || '').toUpperCase();
    if (!['TODO', 'IN_PROGRESS', 'DONE'].includes(status)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_STATUS', message: 'Status must be TODO, IN_PROGRESS, or DONE.' } });
    }
    await prisma.eventTask.updateMany({ where: { id: req.params.taskId, eventId: ev.id }, data: { status } });
    res.json({ ok: true, data: { status }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId/tasks/:taskId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    await prisma.eventTask.deleteMany({ where: { id: req.params.taskId, eventId: ev.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.post('/events/:eventId/budget', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const schema = z.object({
      category: z.string().trim().min(2).max(100),
      vendorName: z.string().trim().max(120).default(''),
      estimatedMinor: z.number().int().min(0).default(0),
      actualMinor: z.number().int().min(0).default(0),
      paidMinor: z.number().int().min(0).default(0),
      notes: z.string().trim().max(300).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid budget item.' } });
    }
    const item = await prisma.eventBudgetItem.create({
      data: { eventId: ev.id, ...parsed.data },
    });
    res.status(201).json({ ok: true, data: { item }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.delete('/events/:eventId/budget/:itemId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    await prisma.eventBudgetItem.deleteMany({ where: { id: req.params.itemId, eventId: ev.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

v1EventRouter.get('/events/:eventId/registrations/export.csv', async (req: AuthenticatedRequest, res, next) => {
  try {
    const ev = await getOwnedEventOr404(req.params.eventId, req.user!.sub, req.user!.role === 'SUPER_ADMIN');
    if (!ev) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });

    const regs = await prisma.eventRegistration.findMany({
      where: { eventId: ev.id },
      include: { ticketType: true },
      orderBy: { createdAt: 'desc' },
    });

    const header = [
      'Guest Name',
      'Status',
      'Headcount',
      'Email',
      'Phone',
      'Company',
      'Designation',
      'Ticket Tier',
      'Dietary',
      'Locale',
      'Pass Code',
      'Checked In At',
      'Submitted At',
    ];
    const lines = [
      header.join(','),
      ...regs.map((r) =>
        [
          csvSafe(r.guestName),
          csvSafe(r.attendanceStatus),
          r.attendeeCount,
          csvSafe(r.email),
          csvSafe(r.phoneE164 || ''),
          csvSafe(r.company),
          csvSafe(r.designation),
          csvSafe(r.ticketType?.name || ''),
          csvSafe(r.dietaryPreferences),
          csvSafe(r.submittedLocale),
          csvSafe(r.checkInToken),
          csvSafe(r.checkedInAt?.toISOString() || ''),
          csvSafe(r.createdAt.toISOString()),
        ].join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${ev.slug}-registrations.csv"`);
    res.send(lines.join('\r\n'));
  } catch (err) {
    next(err);
  }
});
