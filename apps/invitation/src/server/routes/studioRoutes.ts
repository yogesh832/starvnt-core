import bcrypt from 'bcryptjs';
import multer from 'multer';
import QRCode from 'qrcode';
import { Router, type Request } from 'express';
import { prisma } from '../db.ts';
import { hashIp, requireAuth, type AuthenticatedRequest } from '../authMiddleware.ts';
import {
  CeremonySchema,
  GuestCreateSchema,
  LoveStorySchema,
  WeddingUpdateSchema,
  evaluateWeddingPublishReadiness,
  safeJsonParse,
} from '../validationService.ts';
import { ALLOWED_MEDIA_MIMES, getStorageAdapter } from '../storageAdapter.ts';
import { buildGuestListCsv, buildRsvpCsv, computeWeddingRsvpStats } from '../csvService.ts';
import { buildPublicWeddingData, renderLiveWeddingSsrHtml } from '../ssrService.ts';
import { BENGALI_CEREMONY_PRESETS } from '../themes.ts';

export const studioRouter = Router();
studioRouter.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB upper bound (per-type caps enforced in StorageAdapter)
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MEDIA_MIMES[file.mimetype]) cb(null, true);
    else cb(new Error('Unsupported media format.'));
  },
});

export function resolveBaseUrl(req: Request): string {
  if (process.env.APP_URL && /^https?:\/\//i.test(process.env.APP_URL)) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

async function getOwnedWedding(ownerId: string) {
  return prisma.wedding.findFirst({
    where: { ownerId, archivedAt: null },
    include: {
      theme: true,
      events: { orderBy: { sortOrder: 'asc' } },
      mediaAssets: { orderBy: { createdAt: 'desc' } },
      loveStories: { include: { mediaAsset: true }, orderBy: { sortOrder: 'asc' } },
      guests: { orderBy: { createdAt: 'desc' } },
      rsvps: { orderBy: { createdAt: 'desc' } },
      blessings: { orderBy: { createdAt: 'desc' } },
      guestUploads: { include: { mediaAsset: true }, orderBy: { createdAt: 'desc' } },
      analytics: { orderBy: { dayBucket: 'desc' }, take: 60 },
      subscription: true,
    },
  });
}

studioRouter.get('/themes', async (_req, res, next) => {
  try {
    const themes = await prisma.weddingTheme.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({
      ok: true,
      data: {
        themes: themes.map((t) => ({ ...t, palette: safeJsonParse(t.paletteJson, {}) })),
        ceremonyPresets: BENGALI_CEREMONY_PRESETS,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Get Full Client Wedding Workspace (strictly tenant-isolated to req.user.sub)
studioRouter.get('/wedding', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await getOwnedWedding(req.user!.sub);
    if (!wedding) {
      res.status(404).json({ ok: false, data: null, error: { code: 'NO_WORKSPACE', message: 'No wedding workspace found for this account.' } });
      return;
    }

    const rsvpStats = computeWeddingRsvpStats(wedding.rsvps, wedding.events);
    const analyticsTotals = wedding.analytics.reduce(
      (acc, d) => {
        acc.visits += d.visits;
        acc.mapClicks += d.mapClicks;
        acc.calendarDownloads += d.calendarDownloads;
        acc.whatsappClicks += d.whatsappClicks;
        acc.qrScans += d.qrScans;
        return acc;
      },
      { visits: 0, mapClicks: 0, calendarDownloads: 0, whatsappClicks: 0, qrScans: 0 }
    );
    const storageUsedBytes = wedding.mediaAssets.reduce((sum, a) => sum + a.sizeBytes, 0);
    const readiness = evaluateWeddingPublishReadiness(wedding);
    const liveUrl = `${resolveBaseUrl(req)}/${wedding.slug}`;

    res.json({
      ok: true,
      data: {
        wedding: {
          ...wedding,
          accessPasswordSet: Boolean(wedding.accessPasswordHash),
          accessPasswordHash: undefined,
          theme: { ...wedding.theme, palette: safeJsonParse(wedding.theme.paletteJson, {}) },
          rsvps: wedding.rsvps.map((r) => ({
            ...r,
            selectedCeremonyIds: safeJsonParse<string[]>(r.selectedCeremonyIdsJson, []),
          })),
          guests: wedding.guests.map((g) => ({
            ...g,
            invitedCeremonyIds: safeJsonParse<string[]>(g.invitedCeremonyIdsJson, []),
          })),
        },
        liveUrl,
        readiness,
        metrics: {
          ...rsvpStats,
          ...analyticsTotals,
          totalBlessings: wedding.blessings.length,
          approvedBlessings: wedding.blessings.filter((b) => b.status === 'APPROVED').length,
          uploadedMediaCount: wedding.mediaAssets.length,
          storageUsedBytes,
          storageQuotaBytes: wedding.subscription?.storageQuotaBytes || 524288000,
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Update Wedding Workspace (Real-time Auto-Save & Manual Save)
studioRouter.patch('/wedding', async (req: AuthenticatedRequest, res, next) => {
  try {
    const existing = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!existing) {
      res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding workspace not found.' } });
      return;
    }

    const parsed = WeddingUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid wedding details.' },
      });
      return;
    }

    const d = parsed.data;
    const updateData: Record<string, unknown> = {};

    if (d.slug && d.slug !== existing.slug) {
      const taken = await prisma.wedding.findUnique({ where: { slug: d.slug } });
      if (taken) {
        res.status(409).json({ ok: false, data: null, error: { code: 'SLUG_TAKEN', message: `URL "/${d.slug}" is already taken.` } });
        return;
      }
      updateData.slug = d.slug;
    }

    if (d.themeId) {
      const themeExists = await prisma.weddingTheme.findFirst({ where: { id: d.themeId, isActive: true } });
      if (!themeExists) {
        res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_THEME', message: 'Selected theme is unavailable.' } });
        return;
      }
      updateData.themeId = d.themeId;
    }

    // Verify any referenced mediaAssetIds belong strictly to THIS wedding (multi-tenant isolation!)
    const mediaSlotFields = ['bridePhotoId', 'groomPhotoId', 'couplePhotoId', 'coverVideoId', 'backgroundMusicId'] as const;
    for (const field of mediaSlotFields) {
      if (d[field] !== undefined) {
        const assetId = d[field];
        if (assetId === null || assetId === '') {
          updateData[field] = null;
        } else {
          const ownedAsset = await prisma.mediaAsset.findFirst({ where: { id: assetId, weddingId: existing.id } });
          if (!ownedAsset) {
            res.status(403).json({ ok: false, data: null, error: { code: 'INVALID_ASSET', message: 'Media asset does not belong to this wedding.' } });
            return;
          }
          updateData[field] = ownedAsset.id;
        }
      }
    }

    const directFields = [
      'defaultLanguage', 'allowEnglishToggle', 'visibility',
      'brideNameBn', 'brideNameEn', 'brideParentsBn', 'brideParentsEn', 'brideBioBn', 'brideBioEn',
      'groomNameBn', 'groomNameEn', 'groomParentsBn', 'groomParentsEn', 'groomBioBn', 'groomBioEn',
      'familyInfoBn', 'familyInfoEn', 'invitationMessageBn', 'invitationMessageEn',
      'blessingsVerseBn', 'blessingsVerseEn', 'thankYouMessageBn', 'thankYouMessageEn',
      'displayTimezone', 'lagnaTextBn', 'lagnaTextEn',
      'venueNameBn', 'venueNameEn', 'venueAddressBn', 'venueAddressEn', 'venueMapsUrl',
      'receptionDetailsBn', 'receptionDetailsEn',
      'familyContactLabelBn', 'familyContactLabelEn', 'familyPhoneApproved', 'whatsappRsvpEnabled',
      'allowGuestUploads', 'allowBlessings',
    ] as const;

    for (const key of directFields) {
      if (d[key] !== undefined) updateData[key] = d[key];
    }

    if (d.familyPhoneE164 !== undefined) {
      updateData.familyPhoneE164 = d.familyPhoneE164 ? d.familyPhoneE164.trim() : null;
    }
    if (d.weddingDateUtc !== undefined) {
      updateData.weddingDateUtc = d.weddingDateUtc ? new Date(d.weddingDateUtc) : null;
    }
    if (d.weddingEndUtc !== undefined) {
      updateData.weddingEndUtc = d.weddingEndUtc ? new Date(d.weddingEndUtc) : null;
    }
    if (d.accessPassword !== undefined) {
      updateData.accessPasswordHash = d.accessPassword ? await bcrypt.hash(d.accessPassword, 10) : null;
    }

    const updated = await prisma.wedding.update({
      where: { id: existing.id },
      data: updateData,
      include: { events: true },
    });

    res.json({
      ok: true,
      data: {
        id: updated.id,
        slug: updated.slug,
        status: updated.status,
        readiness: evaluateWeddingPublishReadiness(updated),
        updatedAt: updated.updatedAt.toISOString(),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Publishing Lifecycle: Publish / Unpublish / Archive
studioRouter.post('/wedding/publish', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({
      where: { ownerId: req.user!.sub, archivedAt: null },
      include: { events: true },
    });
    if (!wedding) {
      res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
      return;
    }

    const readiness = evaluateWeddingPublishReadiness(wedding);
    if (!readiness.ready) {
      res.status(422).json({
        ok: false,
        data: readiness,
        error: {
          code: 'PUBLISH_BLOCKED',
          message: `Complete ${readiness.blockers.length} required detail(s) before publishing your wedding live.`,
        },
      });
      return;
    }

    const updated = await prisma.wedding.update({
      where: { id: wedding.id },
      data: { status: 'PUBLISHED', publishedAt: wedding.publishedAt || new Date() },
    });

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        weddingId: wedding.id,
        action: 'WEDDING_PUBLISHED',
        metadataJson: JSON.stringify({ slug: updated.slug, visibility: updated.visibility }),
        ipHash: hashIp(req),
      },
    });

    res.json({
      ok: true,
      data: {
        status: updated.status,
        liveUrl: `${resolveBaseUrl(req)}/${updated.slug}`,
        readiness,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

studioRouter.post('/wedding/unpublish', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) {
      res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
      return;
    }
    const updated = await prisma.wedding.update({ where: { id: wedding.id }, data: { status: 'UNPUBLISHED' } });
    await prisma.auditLog.create({
      data: { actorId: req.user!.sub, weddingId: wedding.id, action: 'WEDDING_UNPUBLISHED', ipHash: hashIp(req) },
    });
    res.json({ ok: true, data: { status: updated.status }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.post('/wedding/archive', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) {
      res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
      return;
    }
    const updated = await prisma.wedding.update({ where: { id: wedding.id }, data: { status: 'ARCHIVED' } });
    await prisma.auditLog.create({
      data: { actorId: req.user!.sub, weddingId: wedding.id, action: 'WEDDING_ARCHIVED', ipHash: hashIp(req) },
    });
    res.json({ ok: true, data: { status: updated.status }, error: null });
  } catch (err) {
    next(err);
  }
});

// Real QR Code Generator for the Client's Live Wedding URL
studioRouter.get('/wedding/qr', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) {
      res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
      return;
    }
    const liveUrl = `${resolveBaseUrl(req)}/${wedding.slug}?src=qr`;
    const pngDataUrl = await QRCode.toDataURL(liveUrl, {
      width: 512,
      margin: 2,
      color: { dark: '#4E1122', light: '#FAF6EE' },
    });
    const svg = await QRCode.toString(liveUrl, {
      type: 'svg',
      margin: 2,
      color: { dark: '#4E1122', light: '#FAF6EE' },
    });
    res.json({ ok: true, data: { liveUrl, pngDataUrl, svg }, error: null });
  } catch (err) {
    next(err);
  }
});

// Real-Time SSR Live Preview for Owner (works in Draft, Unpublished, or Published state)
studioRouter.get('/wedding/preview-html', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await getOwnedWedding(req.user!.sub);
    if (!wedding) {
      res.status(404).send('Wedding workspace not found.');
      return;
    }
    const publicData = buildPublicWeddingData(wedding, resolveBaseUrl(req));
    const html = renderLiveWeddingSsrHtml(publicData, true);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(html);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// CEREMONIES CRUD
// ============================================================================
studioRouter.post('/ceremonies', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) {
      res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
      return;
    }
    const parsed = CeremonySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid ceremony.' } });
      return;
    }
    const count = await prisma.weddingEvent.count({ where: { weddingId: wedding.id } });
    const d = parsed.data;
    const created = await prisma.weddingEvent.create({
      data: {
        weddingId: wedding.id,
        ceremonyType: d.ceremonyType,
        titleBn: d.titleBn,
        titleEn: d.titleEn,
        eventDateUtc: d.eventDateUtc ? new Date(d.eventDateUtc) : null,
        endDateUtc: d.endDateUtc ? new Date(d.endDateUtc) : null,
        venueNameBn: d.venueNameBn,
        venueNameEn: d.venueNameEn,
        venueAddressBn: d.venueAddressBn,
        venueAddressEn: d.venueAddressEn,
        dressCodeBn: d.dressCodeBn,
        dressCodeEn: d.dressCodeEn,
        mapsUrl: d.mapsUrl,
        sortOrder: d.sortOrder ?? count,
      },
    });
    res.status(201).json({ ok: true, data: { ceremony: created }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.patch('/ceremonies/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    const existing = await prisma.weddingEvent.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
    if (!existing) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Ceremony not found.' } });

    const parsed = CeremonySchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid ceremony update.' } });
    const d = parsed.data;
    const updated = await prisma.weddingEvent.update({
      where: { id: existing.id },
      data: {
        ...(d.ceremonyType !== undefined ? { ceremonyType: d.ceremonyType } : {}),
        ...(d.titleBn !== undefined ? { titleBn: d.titleBn } : {}),
        ...(d.titleEn !== undefined ? { titleEn: d.titleEn } : {}),
        ...(d.eventDateUtc !== undefined ? { eventDateUtc: d.eventDateUtc ? new Date(d.eventDateUtc) : null } : {}),
        ...(d.endDateUtc !== undefined ? { endDateUtc: d.endDateUtc ? new Date(d.endDateUtc) : null } : {}),
        ...(d.venueNameBn !== undefined ? { venueNameBn: d.venueNameBn } : {}),
        ...(d.venueNameEn !== undefined ? { venueNameEn: d.venueNameEn } : {}),
        ...(d.venueAddressBn !== undefined ? { venueAddressBn: d.venueAddressBn } : {}),
        ...(d.venueAddressEn !== undefined ? { venueAddressEn: d.venueAddressEn } : {}),
        ...(d.dressCodeBn !== undefined ? { dressCodeBn: d.dressCodeBn } : {}),
        ...(d.dressCodeEn !== undefined ? { dressCodeEn: d.dressCodeEn } : {}),
        ...(d.mapsUrl !== undefined ? { mapsUrl: d.mapsUrl } : {}),
        ...(d.sortOrder !== undefined ? { sortOrder: d.sortOrder } : {}),
      },
    });
    res.json({ ok: true, data: { ceremony: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.post('/ceremonies/reorder', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    const ids = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds.map(String) : [];
    for (let i = 0; i < ids.length; i++) {
      await prisma.weddingEvent.updateMany({ where: { id: ids[i], weddingId: wedding.id }, data: { sortOrder: i } });
    }
    res.json({ ok: true, data: { reordered: true }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.delete('/ceremonies/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    await prisma.weddingEvent.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// LOVE STORY CRUD
// ============================================================================
studioRouter.post('/love-story', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    const parsed = LoveStorySchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid milestone.' } });

    const d = parsed.data;
    if (d.mediaAssetId) {
      const owned = await prisma.mediaAsset.findFirst({ where: { id: d.mediaAssetId, weddingId: wedding.id } });
      if (!owned) return void res.status(403).json({ ok: false, data: null, error: { code: 'INVALID_ASSET', message: 'Photo does not belong to this wedding.' } });
    }
    const count = await prisma.loveStory.count({ where: { weddingId: wedding.id } });
    const created = await prisma.loveStory.create({
      data: {
        weddingId: wedding.id,
        titleBn: d.titleBn,
        titleEn: d.titleEn,
        dateLabelBn: d.dateLabelBn,
        dateLabelEn: d.dateLabelEn,
        storyBn: d.storyBn,
        storyEn: d.storyEn,
        mediaAssetId: d.mediaAssetId || null,
        sortOrder: d.sortOrder ?? count,
      },
      include: { mediaAsset: true },
    });
    res.status(201).json({ ok: true, data: { story: created }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.delete('/love-story/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    await prisma.loveStory.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// MEDIA STUDIO (REAL UPLOAD, QUOTA CHECK, FOCAL CROP/REPOSITION, DELETE)
// ============================================================================
studioRouter.post('/media', upload.single('file'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({
      where: { ownerId: req.user!.sub, archivedAt: null },
      include: { subscription: true, mediaAssets: { select: { sizeBytes: true } } },
    });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    if (!req.file) return void res.status(400).json({ ok: false, data: null, error: { code: 'NO_FILE', message: 'Select a media file to upload.' } });

    const usedBytes = wedding.mediaAssets.reduce((s, a) => s + a.sizeBytes, 0);
    const quotaBytes = wedding.subscription?.storageQuotaBytes || 524288000;
    if (usedBytes + req.file.size > quotaBytes) {
      res.status(413).json({
        ok: false,
        data: null,
        error: { code: 'QUOTA_EXCEEDED', message: 'Storage quota reached. Delete unused media or upgrade your plan.' },
      });
      return;
    }

    const allowedCategories = new Set([
      'BRIDE', 'GROOM', 'COUPLE', 'PRE_WEDDING', 'FAMILY', 'VIDEO', 'LOVE_STORY', 'MUSIC', 'GALLERY',
    ]);
    const category = allowedCategories.has(String(req.body.category || '').toUpperCase())
      ? String(req.body.category).toUpperCase()
      : 'GALLERY';

    const adapter = getStorageAdapter();
    const stored = await adapter.saveFile({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
      weddingId: wedding.id,
    });

    const asset = await prisma.mediaAsset.create({
      data: {
        weddingId: wedding.id,
        uploadedById: req.user!.sub,
        category,
        url: stored.url,
        storageKey: stored.storageKey,
        originalName: req.file.originalname.slice(0, 140),
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        captionBn: String(req.body.captionBn || '').trim().slice(0, 200),
        captionEn: String(req.body.captionEn || '').trim().slice(0, 200),
        isPrivate: req.body.isPrivate === 'true',
        storageProvider: stored.storageProvider,
      },
    });

    // Auto-assign dedicated slots when uploaded directly to them
    const slotPatch: Record<string, string> = {};
    if (category === 'BRIDE' && stored.mimeType.startsWith('image/')) slotPatch.bridePhotoId = asset.id;
    if (category === 'GROOM' && stored.mimeType.startsWith('image/')) slotPatch.groomPhotoId = asset.id;
    if (category === 'COUPLE' && stored.mimeType.startsWith('image/')) slotPatch.couplePhotoId = asset.id;
    if (category === 'VIDEO' && stored.mimeType.startsWith('video/')) slotPatch.coverVideoId = asset.id;
    if (category === 'MUSIC' && stored.mimeType.startsWith('audio/')) slotPatch.backgroundMusicId = asset.id;
    if (Object.keys(slotPatch).length > 0) {
      await prisma.wedding.update({ where: { id: wedding.id }, data: slotPatch });
    }

    res.status(201).json({ ok: true, data: { asset }, error: null });
  } catch (err) {
    if (err instanceof Error) {
      res.status(400).json({ ok: false, data: null, error: { code: 'UPLOAD_FAILED', message: err.message } });
      return;
    }
    next(err);
  }
});

studioRouter.patch('/media/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    const asset = await prisma.mediaAsset.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
    if (!asset) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Media asset not found.' } });

    const focalX = typeof req.body.focalX === 'number' ? Math.max(0, Math.min(100, req.body.focalX)) : asset.focalX;
    const focalY = typeof req.body.focalY === 'number' ? Math.max(0, Math.min(100, req.body.focalY)) : asset.focalY;
    const updated = await prisma.mediaAsset.update({
      where: { id: asset.id },
      data: {
        focalX,
        focalY,
        ...(typeof req.body.captionBn === 'string' ? { captionBn: req.body.captionBn.slice(0, 200) } : {}),
        ...(typeof req.body.captionEn === 'string' ? { captionEn: req.body.captionEn.slice(0, 200) } : {}),
        ...(typeof req.body.isPrivate === 'boolean' ? { isPrivate: req.body.isPrivate } : {}),
      },
    });
    res.json({ ok: true, data: { asset: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.delete('/media/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    const asset = await prisma.mediaAsset.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
    if (!asset) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Media asset not found.' } });

    const clearSlots: Record<string, null> = {};
    if (wedding.bridePhotoId === asset.id) clearSlots.bridePhotoId = null;
    if (wedding.groomPhotoId === asset.id) clearSlots.groomPhotoId = null;
    if (wedding.couplePhotoId === asset.id) clearSlots.couplePhotoId = null;
    if (wedding.coverVideoId === asset.id) clearSlots.coverVideoId = null;
    if (wedding.backgroundMusicId === asset.id) clearSlots.backgroundMusicId = null;
    if (Object.keys(clearSlots).length > 0) {
      await prisma.wedding.update({ where: { id: wedding.id }, data: clearSlots });
    }

    await getStorageAdapter().deleteFile(asset.storageKey);
    await prisma.mediaAsset.delete({ where: { id: asset.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// GUEST LIST, CSV EXPORTS & MODERATION (BLESSINGS + GUEST PHOTO UPLOADS)
// ============================================================================
studioRouter.post('/guests', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    const parsed = GuestCreateSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid guest.' } });
    const d = parsed.data;
    const guest = await prisma.guest.create({
      data: {
        weddingId: wedding.id,
        fullName: d.fullName,
        phoneE164: d.phoneE164 || null,
        email: d.email || null,
        familySide: d.familySide,
        maxPartySize: d.maxPartySize,
        invitedCeremonyIdsJson: JSON.stringify(d.invitedCeremonyIds),
        notes: d.notes,
      },
    });
    res.status(201).json({ ok: true, data: { guest }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.delete('/guests/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    await prisma.guest.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.get('/rsvps/export.csv', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({
      where: { ownerId: req.user!.sub, archivedAt: null },
      include: { rsvps: { orderBy: { createdAt: 'desc' } }, events: true },
    });
    if (!wedding) return void res.status(404).send('Not found');
    const csv = buildRsvpCsv(wedding.rsvps, wedding.events);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${wedding.slug}-rsvps.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

studioRouter.get('/guests/export.csv', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({
      where: { ownerId: req.user!.sub, archivedAt: null },
      include: { guests: { orderBy: { createdAt: 'desc' } } },
    });
    if (!wedding) return void res.status(404).send('Not found');
    const csv = buildGuestListCsv(wedding.guests);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${wedding.slug}-guest-list.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

studioRouter.patch('/blessings/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    const status = String(req.body?.status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_STATUS', message: 'Invalid status.' } });
    }
    await prisma.blessing.updateMany({ where: { id: req.params.id, weddingId: wedding.id }, data: { status } });
    res.json({ ok: true, data: { status }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.delete('/blessings/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    await prisma.blessing.deleteMany({ where: { id: req.params.id, weddingId: wedding.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.patch('/guest-uploads/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    const status = String(req.body?.status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_STATUS', message: 'Invalid status.' } });
    }
    const gu = await prisma.guestUpload.findFirst({ where: { id: req.params.id, weddingId: wedding.id } });
    if (!gu) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Guest upload not found.' } });
    await prisma.guestUpload.update({ where: { id: gu.id }, data: { status } });
    // Keep underlying media private until explicitly approved!
    await prisma.mediaAsset.update({ where: { id: gu.mediaAssetId }, data: { isPrivate: status !== 'APPROVED' } });
    res.json({ ok: true, data: { status }, error: null });
  } catch (err) {
    next(err);
  }
});

studioRouter.delete('/guest-uploads/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findFirst({ where: { ownerId: req.user!.sub, archivedAt: null } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
    const gu = await prisma.guestUpload.findFirst({
      where: { id: req.params.id, weddingId: wedding.id },
      include: { mediaAsset: true },
    });
    if (!gu) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Guest upload not found.' } });
    await getStorageAdapter().deleteFile(gu.mediaAsset.storageKey);
    await prisma.guestUpload.delete({ where: { id: gu.id } });
    await prisma.mediaAsset.delete({ where: { id: gu.mediaAssetId } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});
