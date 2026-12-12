import bcrypt from 'bcryptjs';
import multer from 'multer';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../db.ts';
import {
  GUEST_UNLOCK_COOKIE_PREFIX,
  hashIp,
  setHttpOnlyCookie,
  signWeddingUnlockToken,
  verifyWeddingUnlockToken,
} from '../authMiddleware.ts';
import { PublicBlessingSchema, PublicRsvpSchema, safeJsonParse } from '../validationService.ts';
import { buildWeddingIcs } from '../icsService.ts';
import { getStorageAdapter } from '../storageAdapter.ts';

export const publicRouter = Router();

const guestActionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, data: null, error: { code: 'RATE_LIMITED', message: 'Too many submissions. Please try again later.' } },
});

const guestUploadMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPEG, PNG, and WebP photographs are allowed.'));
  },
});

// Public Bengali Theme Showcase (pure design themes — zero fictional couple data)
publicRouter.get('/themes', async (_req, res, next) => {
  try {
    const themes = await prisma.weddingTheme.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({
      ok: true,
      data: {
        themes: themes.map((t) => ({
          id: t.id,
          key: t.key,
          nameBn: t.nameBn,
          nameEn: t.nameEn,
          descriptionBn: t.descriptionBn,
          descriptionEn: t.descriptionEn,
          motifStyle: t.motifStyle,
          palette: safeJsonParse(t.paletteJson, {}),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

async function resolvePublishedWedding(slug: string, req: any) {
  const wedding = await prisma.wedding.findFirst({
    where: { slug: slug.toLowerCase(), status: 'PUBLISHED', archivedAt: null },
    include: { events: true, subscription: true },
  });
  if (!wedding || wedding.visibility === 'PRIVATE') return { wedding: null, locked: false };
  if (wedding.visibility === 'PASSWORD_PROTECTED') {
    const cookieTok = req.cookies?.[`${GUEST_UNLOCK_COOKIE_PREFIX}${wedding.id}`];
    if (!cookieTok || !verifyWeddingUnlockToken(cookieTok, wedding.id)) {
      return { wedding, locked: true };
    }
  }
  return { wedding, locked: false };
}

// Unlock Password-Protected Wedding
publicRouter.post('/weddings/:slug/unlock', guestActionLimiter, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase();
    const password = String(req.body?.password || '');
    const wedding = await prisma.wedding.findFirst({
      where: { slug, status: 'PUBLISHED', visibility: 'PASSWORD_PROTECTED', archivedAt: null },
    });
    if (!wedding || !wedding.accessPasswordHash) {
      res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });
      return;
    }
    const valid = await bcrypt.compare(password, wedding.accessPasswordHash);
    if (!valid) {
      res.status(401).json({ ok: false, data: null, error: { code: 'INVALID_PASSWORD', message: 'Incorrect wedding password.' } });
      return;
    }
    const unlockTok = signWeddingUnlockToken(wedding.id);
    setHttpOnlyCookie(res, `${GUEST_UNLOCK_COOKIE_PREFIX}${wedding.id}`, unlockTok, 21600);
    res.json({ ok: true, data: { unlocked: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// Real Calendar (.ics) Download
publicRouter.get('/weddings/:slug/calendar.ics', async (req, res, next) => {
  try {
    const { wedding, locked } = await resolvePublishedWedding(req.params.slug, req);
    if (!wedding || locked) return void res.status(404).send('Not found');
    const lang = req.query.lang === 'en' ? 'en' : 'bn';
    const ceremonyId = typeof req.query.ceremonyId === 'string' ? req.query.ceremonyId : undefined;
    const ics = buildWeddingIcs(wedding, { ceremonyId, lang });
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${ics.filename}"`);
    res.send(ics.content);
  } catch (err) {
    next(err);
  }
});

// Live Guest RSVP Submission (Saved to DB)
publicRouter.post('/weddings/:slug/rsvp', guestActionLimiter, async (req, res, next) => {
  try {
    const { wedding, locked } = await resolvePublishedWedding(req.params.slug, req);
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Published wedding not found.' } });
    if (locked) return void res.status(401).json({ ok: false, data: null, error: { code: 'LOCKED', message: 'Unlock wedding first.' } });

    const parsed = PublicRsvpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid RSVP.' } });
      return;
    }
    if (parsed.data.website && parsed.data.website.trim()) {
      res.status(200).json({ ok: true, data: { saved: true }, error: null });
      return;
    }

    const validCeremonyIds = new Set(wedding.events.map((e) => e.id));
    const selectedIds = parsed.data.selectedCeremonyIds.filter((id) => validCeremonyIds.has(id));

    const rsvp = await prisma.rSVP.create({
      data: {
        weddingId: wedding.id,
        guestName: parsed.data.guestName,
        attendanceStatus: parsed.data.attendanceStatus,
        attendeeCount: parsed.data.attendanceStatus === 'DECLINED' ? 0 : parsed.data.attendeeCount,
        selectedCeremonyIdsJson: JSON.stringify(selectedIds),
        dietaryPreferences: parsed.data.dietaryPreferences,
        personalMessage: parsed.data.personalMessage,
        channel: parsed.data.channel,
        submittedIpHash: hashIp(req),
      },
    });

    res.status(201).json({ ok: true, data: { id: rsvp.id, attendanceStatus: rsvp.attendanceStatus }, error: null });
  } catch (err) {
    next(err);
  }
});

// Live Guest Blessing / Wish Submission (Enters Owner Moderation Queue)
publicRouter.post('/weddings/:slug/blessings', guestActionLimiter, async (req, res, next) => {
  try {
    const { wedding, locked } = await resolvePublishedWedding(req.params.slug, req);
    if (!wedding || !wedding.allowBlessings) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_AVAILABLE', message: 'Wishes are currently disabled for this wedding.' } });
    }
    if (locked) return void res.status(401).json({ ok: false, data: null, error: { code: 'LOCKED', message: 'Unlock wedding first.' } });

    const parsed = PublicBlessingSchema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid wish.' } });
    }
    if (parsed.data.website && parsed.data.website.trim()) {
      return void res.status(200).json({ ok: true, data: { submitted: true }, error: null });
    }

    const blessing = await prisma.blessing.create({
      data: {
        weddingId: wedding.id,
        authorName: parsed.data.authorName,
        relation: parsed.data.relation,
        message: parsed.data.message,
        status: 'PENDING',
      },
    });
    res.status(201).json({ ok: true, data: { id: blessing.id, status: blessing.status }, error: null });
  } catch (err) {
    next(err);
  }
});

// Consent-Based Guest Photo Upload (Only when enabled by owner; strictly PENDING & private until approved)
publicRouter.post('/weddings/:slug/guest-uploads', guestActionLimiter, guestUploadMulter.single('file'), async (req, res, next) => {
  try {
    const { wedding, locked } = await resolvePublishedWedding(req.params.slug, req);
    if (!wedding || !wedding.allowGuestUploads) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'UPLOADS_DISABLED', message: 'Guest photo uploads are not enabled for this wedding.' } });
    }
    if (locked) return void res.status(401).json({ ok: false, data: null, error: { code: 'LOCKED', message: 'Unlock wedding first.' } });
    if (!req.file) return void res.status(400).json({ ok: false, data: null, error: { code: 'NO_FILE', message: 'Attach a photograph to upload.' } });

    const uploaderName = String(req.body?.uploaderName || '').trim().slice(0, 100);
    const consent = req.body?.consent === 'on' || req.body?.consent === 'true' || req.body?.consent === true;
    if (uploaderName.length < 2 || !consent) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'CONSENT_REQUIRED', message: 'Name and photo sharing consent are required.' } });
    }

    const usedBytes = (await prisma.mediaAsset.aggregate({ where: { weddingId: wedding.id }, _sum: { sizeBytes: true } }))._sum.sizeBytes || 0;
    const quota = wedding.subscription?.storageQuotaBytes || 524288000;
    if (usedBytes + req.file.size > quota) {
      return void res.status(413).json({ ok: false, data: null, error: { code: 'QUOTA_EXCEEDED', message: 'Wedding album storage limit reached.' } });
    }

    const stored = await getStorageAdapter().saveFile({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
      weddingId: wedding.id,
    });

    const asset = await prisma.mediaAsset.create({
      data: {
        weddingId: wedding.id,
        category: 'GUEST_UPLOAD',
        url: stored.url,
        storageKey: stored.storageKey,
        originalName: req.file.originalname.slice(0, 140),
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        isPrivate: true, // Strictly private until owner approves!
        storageProvider: stored.storageProvider,
      },
    });

    const gu = await prisma.guestUpload.create({
      data: {
        weddingId: wedding.id,
        uploaderName,
        caption: String(req.body?.caption || '').trim().slice(0, 200),
        mediaAssetId: asset.id,
        status: 'PENDING',
        consentConfirmed: true,
      },
    });

    res.status(201).json({ ok: true, data: { id: gu.id, status: gu.status }, error: null });
  } catch (err) {
    if (err instanceof Error) {
      res.status(400).json({ ok: false, data: null, error: { code: 'UPLOAD_FAILED', message: err.message } });
      return;
    }
    next(err);
  }
});

// Real Privacy-First Wedding Analytics Counter (Zero Artificial Numbers)
publicRouter.post('/weddings/:slug/track', async (req, res, next) => {
  try {
    const action = String(req.body?.action || '');
    const fieldMap: Record<string, string> = {
      visit: 'visits',
      mapClick: 'mapClicks',
      calendarDownload: 'calendarDownloads',
      whatsappClick: 'whatsappClicks',
      qrScan: 'qrScans',
    };
    const col = fieldMap[action];
    if (!col) return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_ACTION', message: 'Invalid metric.' } });

    const wedding = await prisma.wedding.findFirst({
      where: { slug: String(req.params.slug || '').toLowerCase(), status: 'PUBLISHED', archivedAt: null },
      select: { id: true },
    });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Wedding not found.' } });

    const dayBucket = new Date().toISOString().slice(0, 10);
    await prisma.weddingAnalytics.upsert({
      where: { weddingId_dayBucket: { weddingId: wedding.id, dayBucket } },
      create: { weddingId: wedding.id, dayBucket, [col]: 1 },
      update: { [col]: { increment: 1 } },
    });
    res.json({ ok: true, data: { tracked: action }, error: null });
  } catch (err) {
    next(err);
  }
});
