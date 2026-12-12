import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.ts';
import { hashIp, requireAuth, requireSuperAdmin, type AuthenticatedRequest } from '../authMiddleware.ts';
import { safeJsonParse } from '../validationService.ts';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireSuperAdmin);

// Real Platform Analytics Overview (Zero Artificial Numbers)
adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const [
      totalClients,
      suspendedClients,
      totalWorkspaces,
      publishedWeddings,
      totalRsvps,
      totalBlessings,
      pendingModerationBlessings,
      pendingGuestUploads,
      storageAgg,
      visitsAgg,
      totalEvents,
      publishedEvents,
      totalEventRegistrations,
      eventStorageAgg,
      eventVisitsAgg,
      aiUsageAgg,
      totalVendors,
      verifiedVendors,
      totalBookings,
      pendingOrders,
      openIncidents,
      activeEntitlements,
    ] = await Promise.all([
      prisma.user.count({ where: { role: 'CLIENT', archivedAt: null } }),
      prisma.user.count({ where: { role: 'CLIENT', isSuspended: true, archivedAt: null } }),
      prisma.wedding.count({ where: { archivedAt: null } }),
      prisma.wedding.count({ where: { status: 'PUBLISHED', archivedAt: null } }),
      prisma.rSVP.count(),
      prisma.blessing.count(),
      prisma.blessing.count({ where: { status: { in: ['PENDING', 'REPORTED'] } } }),
      prisma.guestUpload.count({ where: { status: { in: ['PENDING', 'REPORTED'] } } }),
      prisma.mediaAsset.aggregate({ _sum: { sizeBytes: true }, _count: { id: true } }),
      prisma.weddingAnalytics.aggregate({ _sum: { visits: true } }),
      prisma.event.count({ where: { archivedAt: null } }),
      prisma.event.count({ where: { status: 'PUBLISHED', archivedAt: null } }),
      prisma.eventRegistration.count(),
      prisma.eventMediaAsset.aggregate({ _sum: { sizeBytes: true }, _count: { id: true } }),
      prisma.eventAnalyticsDay.aggregate({ _sum: { visits: true } }),
      prisma.aIUsageLog.aggregate({ _count: { id: true }, _sum: { inputTokens: true, outputTokens: true } }),
      prisma.vendor.count(),
      prisma.vendor.count({ where: { verificationStatus: 'VERIFIED', isActive: true, bookingEligible: true } }),
      prisma.booking.count(),
      prisma.order.count({ where: { status: 'PENDING_PAYMENT' } }),
      prisma.eventIncident.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
      prisma.entitlement.count({ where: { status: 'ACTIVE' } }),
    ]);

    res.json({
      ok: true,
      data: {
        totalClients,
        suspendedClients,
        totalWorkspaces,
        publishedWeddings,
        totalRsvps,
        totalBlessings,
        pendingModeration: pendingModerationBlessings + pendingGuestUploads,
        totalMediaAssets: storageAgg._count.id + eventStorageAgg._count.id,
        totalStorageBytes: (storageAgg._sum.sizeBytes || 0) + (eventStorageAgg._sum.sizeBytes || 0),
        totalVisits: (visitsAgg._sum.visits || 0) + (eventVisitsAgg._sum.visits || 0),
        totalEvents,
        publishedEvents,
        totalEventRegistrations,
        totalAiCalls: aiUsageAgg._count.id,
        totalAiTokens: (aiUsageAgg._sum.inputTokens || 0) + (aiUsageAgg._sum.outputTokens || 0),
        totalVendors,
        verifiedVendors,
        totalBookings,
        pendingOrders,
        openIncidents,
        activeEntitlements,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Manage Registered Clients
adminRouter.get('/clients', async (_req, res, next) => {
  try {
    const clients = await prisma.user.findMany({
      where: { role: 'CLIENT', archivedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        phoneE164: true,
        emailVerified: true,
        isSuspended: true,
        createdAt: true,
        weddings: {
          select: {
            id: true,
            slug: true,
            status: true,
            visibility: true,
            customDomain: true,
            brideNameBn: true,
            groomNameBn: true,
            brideNameEn: true,
            groomNameEn: true,
            subscription: true,
            _count: { select: { rsvps: true, mediaAssets: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ ok: true, data: { clients }, error: null });
  } catch (err) {
    next(err);
  }
});

// Suspend or Restore Client Account
adminRouter.patch('/clients/:id/status', async (req: AuthenticatedRequest, res, next) => {
  try {
    const isSuspended = Boolean(req.body?.isSuspended);
    const target = await prisma.user.findFirst({ where: { id: req.params.id, role: 'CLIENT' } });
    if (!target) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Client not found.' } });

    await prisma.user.update({ where: { id: target.id }, data: { isSuspended } });
    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: isSuspended ? 'ADMIN_SUSPENDED_CLIENT' : 'ADMIN_RESTORED_CLIENT',
        metadataJson: JSON.stringify({ targetUserId: target.id, email: target.email }),
        ipHash: hashIp(req),
      },
    });
    res.json({ ok: true, data: { id: target.id, isSuspended }, error: null });
  } catch (err) {
    next(err);
  }
});

// Manage Wedding Workspaces, Custom Domains & Subscription Plans
adminRouter.get('/weddings', async (_req, res, next) => {
  try {
    const weddings = await prisma.wedding.findMany({
      where: { archivedAt: null },
      include: {
        owner: { select: { id: true, name: true, email: true, isSuspended: true } },
        theme: { select: { key: true, nameBn: true, nameEn: true } },
        subscription: true,
        mediaAssets: { select: { sizeBytes: true } },
        _count: { select: { rsvps: true, blessings: true, guestUploads: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({
      ok: true,
      data: {
        weddings: weddings.map((w) => ({
          id: w.id,
          slug: w.slug,
          customDomain: w.customDomain,
          status: w.status,
          visibility: w.visibility,
          coupleLabel:
            [w.groomNameBn || w.groomNameEn, w.brideNameBn || w.brideNameEn].filter(Boolean).join(' & ') ||
            '(Details Pending)',
          owner: w.owner,
          theme: w.theme,
          subscription: w.subscription,
          storageUsedBytes: w.mediaAssets.reduce((s, a) => s + a.sizeBytes, 0),
          counts: w._count,
          updatedAt: w.updatedAt.toISOString(),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/weddings/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const wedding = await prisma.wedding.findUnique({ where: { id: req.params.id }, include: { subscription: true } });
    if (!wedding) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Workspace not found.' } });

    const schema = z.object({
      status: z.enum(['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED']).optional(),
      customDomain: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^([a-z0-9-]+\.)+[a-z]{2,}$/, 'Enter a valid domain like wedding.example.com')
        .nullable()
        .optional()
        .or(z.literal('')),
      plan: z.enum(['STARTER', 'ROYAL', 'HERITAGE_CUSTOM']).optional(),
      subscriptionStatus: z.enum(['ACTIVE', 'TRIAL', 'PAST_DUE', 'CANCELLED']).optional(),
      storageQuotaMb: z.number().int().min(50).max(50000).optional(),
      customDomainEnabled: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid update.' } });
    }
    const d = parsed.data;

    await prisma.wedding.update({
      where: { id: wedding.id },
      data: {
        ...(d.status ? { status: d.status } : {}),
        ...(d.customDomain !== undefined ? { customDomain: d.customDomain || null } : {}),
      },
    });

    if (wedding.subscription && (d.plan || d.subscriptionStatus || d.storageQuotaMb || d.customDomainEnabled !== undefined)) {
      await prisma.subscription.update({
        where: { id: wedding.subscription.id },
        data: {
          ...(d.plan ? { plan: d.plan } : {}),
          ...(d.subscriptionStatus ? { status: d.subscriptionStatus } : {}),
          ...(d.storageQuotaMb ? { storageQuotaBytes: d.storageQuotaMb * 1024 * 1024 } : {}),
          ...(d.customDomainEnabled !== undefined ? { customDomainEnabled: d.customDomainEnabled } : {}),
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        weddingId: wedding.id,
        action: 'ADMIN_UPDATED_WORKSPACE',
        metadataJson: JSON.stringify(d),
        ipHash: hashIp(req),
      },
    });

    res.json({ ok: true, data: { updated: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// Theme Engine Management (Create / Toggle / Customize Bengali Themes)
adminRouter.get('/themes', async (_req, res, next) => {
  try {
    const themes = await prisma.weddingTheme.findMany({ orderBy: { sortOrder: 'asc' } });
    res.json({
      ok: true,
      data: { themes: themes.map((t) => ({ ...t, palette: safeJsonParse(t.paletteJson, {}) })) },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/themes', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/),
      nameBn: z.string().trim().min(2).max(100),
      nameEn: z.string().trim().min(2).max(100),
      descriptionBn: z.string().trim().max(300).default(''),
      descriptionEn: z.string().trim().max(300).default(''),
      motifStyle: z.string().trim().default('alpana-royal'),
      palette: z.record(z.string(), z.string()),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid theme.' } });

    const count = await prisma.weddingTheme.count();
    const theme = await prisma.weddingTheme.create({
      data: {
        key: parsed.data.key,
        nameBn: parsed.data.nameBn,
        nameEn: parsed.data.nameEn,
        descriptionBn: parsed.data.descriptionBn,
        descriptionEn: parsed.data.descriptionEn,
        motifStyle: parsed.data.motifStyle,
        paletteJson: JSON.stringify(parsed.data.palette),
        sortOrder: count,
      },
    });

    await prisma.auditLog.create({
      data: { actorId: req.user!.sub, action: 'ADMIN_CREATED_THEME', metadataJson: JSON.stringify({ key: theme.key }), ipHash: hashIp(req) },
    });
    res.status(201).json({ ok: true, data: { theme }, error: null });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/themes/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : undefined;
    const updated = await prisma.weddingTheme.update({
      where: { id: req.params.id },
      data: {
        ...(isActive !== undefined ? { isActive } : {}),
        ...(typeof req.body?.nameBn === 'string' ? { nameBn: req.body.nameBn } : {}),
        ...(typeof req.body?.nameEn === 'string' ? { nameEn: req.body.nameEn } : {}),
      },
    });
    await prisma.auditLog.create({
      data: { actorId: req.user!.sub, action: 'ADMIN_UPDATED_THEME', metadataJson: JSON.stringify({ id: updated.id, isActive }), ipHash: hashIp(req) },
    });
    res.json({ ok: true, data: { theme: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// Content Moderation Queue (Reported / Pending Wishes & Guest Uploads)
adminRouter.get('/moderation', async (_req, res, next) => {
  try {
    const [blessings, guestUploads] = await Promise.all([
      prisma.blessing.findMany({
        where: { status: { in: ['REPORTED', 'PENDING'] } },
        include: { wedding: { select: { slug: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.guestUpload.findMany({
        where: { status: { in: ['REPORTED', 'PENDING'] } },
        include: { wedding: { select: { slug: true } }, mediaAsset: { select: { url: true, originalName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    res.json({ ok: true, data: { blessings, guestUploads }, error: null });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/moderation/:type/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const status = String(req.body?.status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_STATUS', message: 'Status must be APPROVED or REJECTED.' } });
    }
    if (req.params.type === 'blessing') {
      await prisma.blessing.update({ where: { id: req.params.id }, data: { status } });
    } else if (req.params.type === 'upload') {
      const gu = await prisma.guestUpload.update({ where: { id: req.params.id }, data: { status } });
      await prisma.mediaAsset.update({ where: { id: gu.mediaAssetId }, data: { isPrivate: status !== 'APPROVED' } });
    } else {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_TYPE', message: 'Type must be blessing or upload.' } });
    }
    await prisma.auditLog.create({
      data: { actorId: req.user!.sub, action: 'ADMIN_MODERATED_CONTENT', metadataJson: JSON.stringify({ type: req.params.type, id: req.params.id, status }), ipHash: hashIp(req) },
    });
    res.json({ ok: true, data: { moderated: true, status }, error: null });
  } catch (err) {
    next(err);
  }
});

// Audit Logs & System Error Monitor
adminRouter.get('/audit-logs', async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: { actor: { select: { name: true, email: true, role: true } }, wedding: { select: { slug: true } } },
      orderBy: { createdAt: 'desc' },
      take: 80,
    });
    res.json({ ok: true, data: { logs }, error: null });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/system-errors', async (_req, res, next) => {
  try {
    const errors = await prisma.systemErrorLog.findMany({ orderBy: { createdAt: 'desc' }, take: 50 });
    res.json({ ok: true, data: { errors }, error: null });
  } catch (err) {
    next(err);
  }
});

// EventVerse AI — Manage All Client Multi-Events
adminRouter.get('/events', async (_req, res, next) => {
  try {
    const events = await prisma.event.findMany({
      where: { archivedAt: null },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { registrations: true, translations: true, mediaAssets: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    res.json({
      ok: true,
      data: {
        events: events.map((e) => ({
          id: e.id,
          slug: e.slug,
          categoryKey: e.categoryKey,
          titleEn: e.titleEn || '(Untitled Draft)',
          status: e.status,
          visibility: e.visibility,
          enabledLocales: safeJsonParse<string[]>(e.enabledLocalesJson, ['en']),
          owner: e.owner,
          counts: e._count,
          updatedAt: e.updatedAt.toISOString(),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/events/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const status = String(req.body?.status || '').toUpperCase();
    if (!['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'].includes(status)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_STATUS', message: 'Invalid status.' } });
    }
    await prisma.event.update({ where: { id: req.params.id }, data: { status } });
    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'ADMIN_UPDATED_EVENT',
        metadataJson: JSON.stringify({ eventId: req.params.id, status }),
        ipHash: hashIp(req),
      },
    });
    res.json({ ok: true, data: { updated: true, status }, error: null });
  } catch (err) {
    next(err);
  }
});

// EventVerse AI — Custom Category Registry (Add New Event Categories Without Code Changes)
adminRouter.get('/categories', async (_req, res, next) => {
  try {
    const customCategories = await prisma.eventCategoryConfig.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({
      ok: true,
      data: {
        categories: customCategories.map((c) => ({
          ...c,
          defaultSections: safeJsonParse<string[]>(c.defaultSectionsJson, []),
          fields: safeJsonParse(c.fieldsJson, []),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/categories', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/).min(2).max(50),
      group: z.enum(['PERSONAL', 'CORPORATE', 'ENTERTAINMENT', 'CUSTOM']).default('CUSTOM'),
      label: z.string().trim().min(2).max(80),
      description: z.string().trim().max(300).default(''),
      rsvpMode: z.enum(['PERSONAL_RSVP', 'CORPORATE_REGISTRATION', 'ENTERTAINMENT_TICKETS']).default('PERSONAL_RSVP'),
      ticketingEligible: z.boolean().default(false),
      defaultThemeFamily: z.enum(['WEDDING', 'BIRTHDAY', 'ANNIVERSARY', 'CORPORATE', 'ENTERTAINMENT']).default('CORPORATE'),
      defaultTone: z.string().trim().max(40).default('Friendly'),
      defaultSections: z.array(z.string()).default(['cover', 'intro', 'details', 'schedule', 'venue', 'rsvp', 'contact']),
      fields: z
        .array(
          z.object({
            key: z.string().trim().min(1).max(50),
            label: z.string().trim().min(1).max(80),
            type: z.enum(['text', 'textarea', 'number', 'select']).default('text'),
            required: z.boolean().optional(),
            translatable: z.boolean().optional(),
            placeholder: z.string().optional(),
          })
        )
        .default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid category definition.' },
      });
    }
    const d = parsed.data;
    const category = await prisma.eventCategoryConfig.upsert({
      where: { key: d.key },
      create: {
        key: d.key,
        group: d.group,
        label: d.label,
        description: d.description,
        rsvpMode: d.rsvpMode,
        ticketingEligible: d.ticketingEligible,
        defaultThemeFamily: d.defaultThemeFamily,
        defaultTone: d.defaultTone,
        defaultSectionsJson: JSON.stringify(d.defaultSections),
        fieldsJson: JSON.stringify(d.fields),
        isActive: true,
      },
      update: {
        group: d.group,
        label: d.label,
        description: d.description,
        rsvpMode: d.rsvpMode,
        ticketingEligible: d.ticketingEligible,
        defaultThemeFamily: d.defaultThemeFamily,
        defaultTone: d.defaultTone,
        defaultSectionsJson: JSON.stringify(d.defaultSections),
        fieldsJson: JSON.stringify(d.fields),
        isActive: true,
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'ADMIN_SAVED_CATEGORY',
        metadataJson: JSON.stringify({ key: category.key, label: category.label }),
        ipHash: hashIp(req),
      },
    });
    res.status(201).json({ ok: true, data: { category }, error: null });
  } catch (err) {
    next(err);
  }
});

// Aura+ AI Usage & Token Monitor
adminRouter.get('/ai-usage', async (_req, res, next) => {
  try {
    const logs = await prisma.aIUsageLog.findMany({
      include: {
        user: { select: { name: true, email: true } },
        event: { select: { slug: true, titleEn: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 80,
    });
    res.json({ ok: true, data: { logs }, error: null });
  } catch (err) {
    next(err);
  }
});
