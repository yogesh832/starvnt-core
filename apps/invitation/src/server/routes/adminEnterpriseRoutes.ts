import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.ts';
import {
  getExternalProviderStatus,
  hashIp,
  requireAuth,
  requireSuperAdmin,
  type AuthenticatedRequest,
} from '../authMiddleware.ts';
import { revokeEntitlementsForBooking } from '../entitlementService.ts';
import { safeJsonParse } from '../validationService.ts';

export const adminEnterpriseRouter = Router();
adminEnterpriseRouter.use(requireAuth, requireSuperAdmin);

// ============================================================================
// 1. SERVICE CATALOG & PACKAGES (ADMIN CURATED — ZERO FAKE VENDORS)
// ============================================================================
adminEnterpriseRouter.get('/services', async (_req, res, next) => {
  try {
    const services = await prisma.service.findMany({
      include: {
        packages: { orderBy: { priceMinor: 'asc' } },
        _count: { select: { vendorServices: true, enquiries: true, bookings: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      ok: true,
      data: {
        services: services.map((s) => ({
          ...s,
          packages: s.packages.map((p) => ({
            ...p,
            deliverables: safeJsonParse<string[]>(p.deliverablesJson, []),
          })),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.post('/services', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/).min(2).max(60),
      name: z.string().trim().min(2).max(120),
      categoryKey: z.enum(['photography', 'catering', 'decor', 'entertainment', 'venue', 'production']),
      description: z.string().trim().max(500).default(''),
      basePriceMinor: z.number().int().min(0).default(0),
      currency: z.string().trim().min(3).max(6).default('INR'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid service.' } });
    }
    const workspaceKey = `workspace:vendor_${parsed.data.categoryKey}`;
    const service = await prisma.service.upsert({
      where: { key: parsed.data.key },
      create: { ...parsed.data, workspaceKey, isActive: true },
      update: { ...parsed.data, workspaceKey, isActive: true },
    });
    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'ADMIN_SAVED_SERVICE',
        metadataJson: JSON.stringify({ key: service.key, categoryKey: service.categoryKey }),
        ipHash: hashIp(req),
      },
    });
    res.status(201).json({ ok: true, data: { service }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.post('/services/:serviceId/packages', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      description: z.string().trim().max(500).default(''),
      priceMinor: z.number().int().min(0),
      currency: z.string().trim().min(3).max(6).default('INR'),
      deliverables: z.array(z.string().trim().min(1)).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid package details required.' } });
    }
    const pkg = await prisma.servicePackage.create({
      data: {
        serviceId: req.params.serviceId,
        name: parsed.data.name,
        description: parsed.data.description,
        priceMinor: parsed.data.priceMinor,
        currency: parsed.data.currency,
        deliverablesJson: JSON.stringify(parsed.data.deliverables),
      },
    });
    res.status(201).json({ ok: true, data: { package: pkg }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. VENDOR KYC & ELIGIBILITY GOVERNANCE (SEPARATE STATES ENFORCED)
// ============================================================================
adminEnterpriseRouter.get('/vendors', async (_req, res, next) => {
  try {
    const vendors = await prisma.vendor.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, phoneE164: true, isSuspended: true } },
        services: { include: { service: { select: { name: true, categoryKey: true } } } },
        _count: { select: { enquiries: true, quotations: true, bookings: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ ok: true, data: { vendors }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.patch('/vendors/:vendorId/verify', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      verificationStatus: z.enum(['VERIFIED', 'REJECTED']),
      isActive: z.boolean().optional(),
      bookingEligible: z.boolean().optional(),
      rejectionReason: z.string().trim().max(300).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid verification decision required.' } });
    }
    const vendor = await prisma.vendor.findUnique({ where: { id: req.params.vendorId } });
    if (!vendor) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Vendor not found.' } });

    const isVerified = parsed.data.verificationStatus === 'VERIFIED';
    const updated = await prisma.vendor.update({
      where: { id: vendor.id },
      data: {
        verificationStatus: parsed.data.verificationStatus,
        isActive: isVerified ? (parsed.data.isActive ?? true) : false,
        bookingEligible: isVerified ? (parsed.data.bookingEligible ?? true) : false,
        verifiedById: isVerified ? req.user!.sub : null,
        verifiedAt: isVerified ? new Date() : null,
        rejectionReason: isVerified ? '' : parsed.data.rejectionReason,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: isVerified ? 'ADMIN_VERIFIED_VENDOR' : 'ADMIN_REJECTED_VENDOR',
        metadataJson: JSON.stringify({
          vendorId: vendor.id,
          businessName: vendor.businessName,
          bookingEligible: updated.bookingEligible,
        }),
        ipHash: hashIp(req),
      },
    });

    res.json({ ok: true, data: { vendor: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. COMMERCE, FINANCE, OFFLINE VERIFICATION, REFUNDS & LEDGER
// ============================================================================
adminEnterpriseRouter.get('/commerce', async (_req, res, next) => {
  try {
    const [enquiries, quotations, bookings] = await Promise.all([
      prisma.enquiry.findMany({
        include: {
          event: { select: { slug: true, titleEn: true } },
          service: { select: { name: true, categoryKey: true } },
          vendor: { select: { businessName: true } },
          hostUser: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
      prisma.quotation.findMany({
        include: {
          event: { select: { slug: true, titleEn: true } },
          vendor: { select: { businessName: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 60,
      }),
      prisma.booking.findMany({
        include: {
          event: { select: { slug: true, titleEn: true } },
          service: { select: { name: true, categoryKey: true } },
          vendor: { select: { businessName: true } },
          hostUser: { select: { name: true, email: true } },
          orders: true,
          entitlements: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
    ]);
    res.json({ ok: true, data: { enquiries, quotations, bookings }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.get('/finance', async (_req, res, next) => {
  try {
    const [orders, payments, refunds, payouts, ledger] = await Promise.all([
      prisma.order.findMany({
        include: {
          event: { select: { slug: true, titleEn: true } },
          booking: { include: { vendor: { select: { id: true, businessName: true } }, service: { select: { name: true } } } },
          payments: true,
          refunds: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 80,
      }),
      prisma.payment.findMany({ orderBy: { createdAt: 'desc' }, take: 80 }),
      prisma.refund.findMany({ orderBy: { createdAt: 'desc' }, take: 60 }),
      prisma.payout.findMany({
        include: { vendor: { select: { businessName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
      prisma.ledgerEntry.findMany({ orderBy: { createdAt: 'desc' }, take: 120 }),
    ]);

    const verifiedPaymentsMinor = payments.filter((p) => p.status === 'VERIFIED').reduce((s, p) => s + p.amountMinor, 0);
    const processedRefundsMinor = refunds.filter((r) => r.status === 'PROCESSED').reduce((s, r) => s + r.amountMinor, 0);
    const paidPayoutsMinor = payouts.filter((p) => p.status === 'PAID').reduce((s, p) => s + p.amountMinor, 0);

    res.json({
      ok: true,
      data: {
        summary: {
          verifiedPaymentsMinor,
          processedRefundsMinor,
          netCollectedMinor: verifiedPaymentsMinor - processedRefundsMinor,
          paidPayoutsMinor,
          pendingOrdersCount: orders.filter((o) => o.status === 'PENDING_PAYMENT').length,
        },
        orders,
        payments,
        refunds,
        payouts,
        ledger,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Audited Super Admin Offline / Bank Payment Verification (Zero Fake Gateway Simulation)
adminEnterpriseRouter.post('/finance/orders/:orderId/verify-offline-payment', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      amountMinor: z.number().int().positive(),
      providerRef: z.string().trim().min(3).max(120),
      proofNote: z.string().trim().min(3).max(400),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Enter valid amount, UTR/bank reference, and verification proof note.' },
      });
    }

    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { booking: true, payments: { where: { status: 'VERIFIED' } } },
    });
    if (!order) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Order not found.' } });
    if (order.status === 'CANCELLED') {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'ORDER_CANCELLED', message: 'Cannot record payment on a cancelled order.' } });
    }

    const payment = await prisma.$transaction(async (tx) => {
      const p = await tx.payment.create({
        data: {
          orderId: order.id,
          provider: 'OFFLINE_BANK',
          providerRef: parsed.data.providerRef,
          amountMinor: parsed.data.amountMinor,
          currency: order.currency,
          status: 'VERIFIED',
          verificationMode: 'ADMIN_OFFLINE',
          verifiedById: req.user!.sub,
          verifiedAt: new Date(),
          proofNote: parsed.data.proofNote,
        },
      });

      const previouslyPaid = order.payments.reduce((s, item) => s + item.amountMinor, 0);
      const totalPaid = previouslyPaid + parsed.data.amountMinor;
      const nextStatus = totalPaid >= order.amountMinor ? 'PAID' : 'PARTIALLY_PAID';
      await tx.order.update({ where: { id: order.id }, data: { status: nextStatus } });

      await tx.ledgerEntry.create({
        data: {
          orderId: order.id,
          bookingId: order.bookingId,
          vendorId: order.booking.vendorId,
          entryType: 'CREDIT_PAYMENT',
          amountMinor: parsed.data.amountMinor,
          currency: order.currency,
          actorId: req.user!.sub,
          reference: parsed.data.providerRef,
          notes: `Admin verified offline payment: ${parsed.data.proofNote}`,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: req.user!.sub,
          action: 'ADMIN_VERIFIED_OFFLINE_PAYMENT',
          metadataJson: JSON.stringify({ orderNumber: order.orderNumber, amountMinor: parsed.data.amountMinor, ref: parsed.data.providerRef }),
          ipHash: hashIp(req),
        },
      });
      return p;
    });

    res.status(201).json({ ok: true, data: { payment }, error: null });
  } catch (err) {
    next(err);
  }
});

// Audited Refund + Double-Entry Ledger Debit + Optional Scoped Entitlement Revocation
adminEnterpriseRouter.post('/finance/payments/:paymentId/refund', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      amountMinor: z.number().int().positive(),
      reason: z.string().trim().min(4).max(300),
      revokeEntitlement: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid refund amount and reason required.' } });
    }

    const payment = await prisma.payment.findUnique({
      where: { id: req.params.paymentId },
      include: { order: { include: { booking: true } }, refunds: true },
    });
    if (!payment || payment.status !== 'VERIFIED') {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Verified payment not found.' } });
    }

    const alreadyRefunded = payment.refunds.reduce((s, r) => s + r.amountMinor, 0);
    if (alreadyRefunded + parsed.data.amountMinor > payment.amountMinor) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'EXCEEDS_PAYMENT', message: 'Refund amount exceeds remaining verified payment balance.' },
      });
    }

    const refund = await prisma.$transaction(async (tx) => {
      const rf = await tx.refund.create({
        data: {
          paymentId: payment.id,
          orderId: payment.orderId,
          amountMinor: parsed.data.amountMinor,
          currency: payment.currency,
          reason: parsed.data.reason,
          status: 'PROCESSED',
          processedById: req.user!.sub,
          processedAt: new Date(),
        },
      });
      await tx.order.update({ where: { id: payment.orderId }, data: { status: 'REFUNDED' } });
      await tx.ledgerEntry.create({
        data: {
          orderId: payment.orderId,
          bookingId: payment.order.bookingId,
          vendorId: payment.order.booking.vendorId,
          entryType: 'DEBIT_REFUND',
          amountMinor: parsed.data.amountMinor,
          currency: payment.currency,
          actorId: req.user!.sub,
          reference: `REFUND-${rf.id.slice(-8).toUpperCase()}`,
          notes: parsed.data.reason,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user!.sub,
          action: 'ADMIN_PROCESSED_REFUND',
          metadataJson: JSON.stringify({ paymentId: payment.id, amountMinor: parsed.data.amountMinor, reason: parsed.data.reason }),
          ipHash: hashIp(req),
        },
      });
      return rf;
    });

    let revokedEntitlements = 0;
    if (parsed.data.revokeEntitlement) {
      revokedEntitlements = await revokeEntitlementsForBooking(payment.order.bookingId, `Refund processed: ${parsed.data.reason}`);
    }

    res.status(201).json({ ok: true, data: { refund, revokedEntitlements }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.post('/finance/bookings/:bookingId/payout', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      amountMinor: z.number().int().positive(),
      reference: z.string().trim().min(3).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid payout amount and reference required.' } });
    }
    const booking = await prisma.booking.findUnique({ where: { id: req.params.bookingId } });
    if (!booking) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Booking not found.' } });

    const payout = await prisma.$transaction(async (tx) => {
      const p = await tx.payout.create({
        data: {
          vendorId: booking.vendorId,
          bookingId: booking.id,
          amountMinor: parsed.data.amountMinor,
          currency: booking.currency,
          status: 'PAID',
          reference: parsed.data.reference,
          paidAt: new Date(),
        },
      });
      await tx.ledgerEntry.create({
        data: {
          bookingId: booking.id,
          vendorId: booking.vendorId,
          entryType: 'CREDIT_PAYOUT',
          amountMinor: parsed.data.amountMinor,
          currency: booking.currency,
          actorId: req.user!.sub,
          reference: parsed.data.reference,
          notes: `Vendor settlement payout for booking ${booking.id}`,
        },
      });
      return p;
    });

    res.status(201).json({ ok: true, data: { payout }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4. OPERATIONS, RBAC, CMS, AURA+ PROMPTS, REPORTS & GLOBAL SETTINGS
// ============================================================================
adminEnterpriseRouter.get('/operations', async (_req, res, next) => {
  try {
    const [incidents, entitlementRules, recentAccessLogs] = await Promise.all([
      prisma.eventIncident.findMany({
        include: { event: { select: { slug: true, titleEn: true } } },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
      prisma.entitlementRule.findMany({ orderBy: { serviceCategoryKey: 'asc' } }),
      prisma.accessLog.findMany({ orderBy: { createdAt: 'desc' }, take: 60 }),
    ]);
    res.json({ ok: true, data: { incidents, entitlementRules, recentAccessLogs }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.get('/rbac', async (_req, res, next) => {
  try {
    const [roles, permissions, organizations] = await Promise.all([
      prisma.role.findMany({
        include: { rolePermissions: { include: { permission: true } }, _count: { select: { memberships: true } } },
        orderBy: { key: 'asc' },
      }),
      prisma.permission.findMany({ orderBy: { key: 'asc' } }),
      prisma.organization.findMany({
        include: { owner: { select: { name: true, email: true } }, _count: { select: { memberships: true, events: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    res.json({
      ok: true,
      data: {
        roles: roles.map((r) => ({
          ...r,
          permissions: r.rolePermissions.map((rp) => rp.permission.key),
        })),
        permissions,
        organizations,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.post('/rbac/roles', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      key: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]+$/).min(3).max(40),
      label: z.string().trim().min(2).max(80),
      description: z.string().trim().max(300).default(''),
      permissionKeys: z.array(z.string()).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid role key (UPPER_SNAKE) and label required.' } });
    }
    const role = await prisma.role.create({
      data: { key: parsed.data.key, label: parsed.data.label, description: parsed.data.description, isSystem: false },
    });
    if (parsed.data.permissionKeys.length > 0) {
      const perms = await prisma.permission.findMany({ where: { key: { in: parsed.data.permissionKeys } } });
      for (const p of perms) {
        await prisma.rolePermission.create({ data: { roleId: role.id, permissionId: p.id } });
      }
    }
    res.status(201).json({ ok: true, data: { role }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.get('/cms', async (_req, res, next) => {
  try {
    const pages = await prisma.cmsPage.findMany({ orderBy: { updatedAt: 'desc' } });
    res.json({ ok: true, data: { pages }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.post('/cms', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/).min(2).max(80),
      title: z.string().trim().min(2).max(160),
      summary: z.string().trim().max(400).default(''),
      body: z.string().trim().max(20000).default(''),
      status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid slug and title required.' } });
    }
    const page = await prisma.cmsPage.upsert({
      where: { slug: parsed.data.slug },
      create: { ...parsed.data, updatedById: req.user!.sub },
      update: { ...parsed.data, updatedById: req.user!.sub },
    });
    res.status(201).json({ ok: true, data: { page }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.get('/aura/prompts', async (_req, res, next) => {
  try {
    const [prompts, proposals, actions] = await Promise.all([
      prisma.promptVersion.findMany({ orderBy: [{ key: 'asc' }, { version: 'desc' }] }),
      prisma.auraProposal.findMany({
        include: { event: { select: { slug: true, titleEn: true } } },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.auraAction.findMany({ orderBy: { createdAt: 'desc' }, take: 40 }),
    ]);
    res.json({ ok: true, data: { prompts, proposals, actions }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.post('/aura/prompts', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      key: z.string().trim().min(3).max(60),
      systemPrompt: z.string().trim().min(10).max(4000),
      model: z.string().trim().min(3).max(60).default('gemini-4-hydrogen'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Prompt key and system instructions required.' } });
    }
    const latest = await prisma.promptVersion.findFirst({
      where: { key: parsed.data.key },
      orderBy: { version: 'desc' },
    });
    const nextVersion = (latest?.version || 0) + 1;

    await prisma.promptVersion.updateMany({ where: { key: parsed.data.key }, data: { isActive: false } });
    const prompt = await prisma.promptVersion.create({
      data: {
        key: parsed.data.key,
        version: nextVersion,
        systemPrompt: parsed.data.systemPrompt,
        model: parsed.data.model,
        isActive: true,
        createdById: req.user!.sub,
      },
    });
    res.status(201).json({ ok: true, data: { prompt }, error: null });
  } catch (err) {
    next(err);
  }
});

adminEnterpriseRouter.get('/settings', async (_req, res, next) => {
  try {
    const [providers, activeEntitlementRules, totalRoles, totalCmsPages] = await Promise.all([
      Promise.resolve(getExternalProviderStatus()),
      prisma.entitlementRule.count({ where: { isActive: true } }),
      prisma.role.count(),
      prisma.cmsPage.count(),
    ]);
    res.json({
      ok: true,
      data: {
        environment: process.env.NODE_ENV || 'development',
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
        activeModel: process.env.AI_MODEL || 'gemini-4-hydrogen',
        providers,
        governance: {
          activeEntitlementRules,
          totalRoles,
          totalCmsPages,
          bookingAccessPolicy: 'Vendor workspaces unlock on confirmed booking; invitations and guest RSVP stay free.',
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});
