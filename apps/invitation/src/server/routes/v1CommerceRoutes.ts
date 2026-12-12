import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.ts';
import { hashIp, requireAuth, requireVendorOrAdmin, type AuthenticatedRequest } from '../authMiddleware.ts';
import { assertEventAccess } from '../rbacService.ts';
import {
  checkWorkspaceEntitlement,
  getEventEntitlementSummary,
  grantEntitlementForBooking,
  revokeEntitlementsForBooking,
} from '../entitlementService.ts';
import { safeJsonParse } from '../validationService.ts';

export const v1CommerceRouter = Router();

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SV-${datePart}-${rand}`;
}

function generateOrgSlug(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'org';
  return `${base}-${crypto.randomBytes(2).toString('hex')}`;
}

// ============================================================================
// 1. ORGANIZATIONS & RBAC DIRECTORY
// ============================================================================
v1CommerceRouter.get('/rbac/roles', requireAuth, async (_req, res, next) => {
  try {
    const roles = await prisma.role.findMany({
      include: { rolePermissions: { include: { permission: true } } },
      orderBy: { key: 'asc' },
    });
    res.json({
      ok: true,
      data: {
        roles: roles.map((r) => ({
          id: r.id,
          key: r.key,
          label: r.label,
          description: r.description,
          isSystem: r.isSystem,
          permissions: r.rolePermissions.map((rp) => rp.permission.key),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.get('/organizations', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const orgs = await prisma.organization.findMany({
      where: {
        OR: [{ ownerId: req.user!.sub }, { memberships: { some: { userId: req.user!.sub, status: 'ACTIVE' } } }],
      },
      include: {
        memberships: {
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
            role: { select: { key: true, label: true } },
          },
        },
        _count: { select: { events: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ ok: true, data: { organizations: orgs }, error: null });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.post('/organizations', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      type: z.enum(['HOST_ORG', 'AGENCY', 'VENDOR_ORG']).default('HOST_ORG'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid organization.' } });
    }

    const ownerRole = await prisma.role.findUnique({ where: { key: 'HOST_OWNER' } });
    const org = await prisma.organization.create({
      data: {
        name: parsed.data.name,
        slug: generateOrgSlug(parsed.data.name),
        type: parsed.data.type,
        ownerId: req.user!.sub,
      },
    });

    if (ownerRole) {
      await prisma.membership.create({
        data: {
          userId: req.user!.sub,
          organizationId: org.id,
          roleId: ownerRole.id,
          status: 'ACTIVE',
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'ORGANIZATION_CREATED',
        metadataJson: JSON.stringify({ orgId: org.id, name: org.name, type: org.type }),
        ipHash: hashIp(req),
      },
    });

    res.status(201).json({ ok: true, data: { organization: org }, error: null });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.post('/organizations/:orgId/members', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const org = await prisma.organization.findUnique({ where: { id: req.params.orgId } });
    if (!org || (org.ownerId !== req.user!.sub && req.user!.role !== 'SUPER_ADMIN')) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Only organization owners can add members.' } });
    }

    const schema = z.object({
      email: z.string().trim().email(),
      roleKey: z.enum(['HOST_OWNER', 'EVENT_PLANNER', 'OPERATIONS_STAFF']).default('EVENT_PLANNER'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid member email and role required.' } });
    }

    const memberUser = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
    if (!memberUser) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'USER_NOT_FOUND', message: 'No registered user found with that email.' } });
    }
    const role = await prisma.role.findUnique({ where: { key: parsed.data.roleKey } });
    if (!role) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'ROLE_NOT_FOUND', message: 'Role not configured.' } });
    }

    const membership = await prisma.membership.upsert({
      where: { userId_organizationId: { userId: memberUser.id, organizationId: org.id } },
      create: { userId: memberUser.id, organizationId: org.id, roleId: role.id, status: 'ACTIVE' },
      update: { roleId: role.id, status: 'ACTIVE' },
      include: {
        user: { select: { id: true, name: true, email: true } },
        role: { select: { key: true, label: true } },
      },
    });

    res.status(201).json({ ok: true, data: { membership }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. SERVICE CATALOG & VERIFIED MARKETPLACE (STRICTLY REAL DATA ONLY)
// ============================================================================
v1CommerceRouter.get('/services', async (_req, res, next) => {
  try {
    const services = await prisma.service.findMany({
      where: { isActive: true },
      include: {
        packages: { where: { isActive: true }, orderBy: { priceMinor: 'asc' } },
        vendorServices: {
          where: {
            isActive: true,
            vendor: { verificationStatus: 'VERIFIED', isActive: true, bookingEligible: true },
          },
          include: {
            vendor: {
              select: { id: true, businessName: true, slug: true, city: true, bio: true, portfolioUrl: true },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    res.json({
      ok: true,
      data: {
        services: services.map((s) => ({
          id: s.id,
          key: s.key,
          name: s.name,
          categoryKey: s.categoryKey,
          description: s.description,
          basePriceMinor: s.basePriceMinor,
          currency: s.currency,
          workspaceKey: s.workspaceKey,
          packages: s.packages.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            priceMinor: p.priceMinor,
            currency: p.currency,
            deliverables: safeJsonParse<string[]>(p.deliverablesJson, []),
          })),
          verifiedVendors: s.vendorServices.map((vs) => ({
            vendorServiceId: vs.id,
            startingPriceMinor: vs.startingPriceMinor,
            currency: vs.currency,
            notes: vs.notes,
            vendor: vs.vendor,
          })),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.get('/vendors', async (_req, res, next) => {
  try {
    const vendors = await prisma.vendor.findMany({
      where: { verificationStatus: 'VERIFIED', isActive: true, bookingEligible: true },
      include: {
        services: {
          where: { isActive: true },
          include: { service: { select: { id: true, key: true, name: true, categoryKey: true, workspaceKey: true } } },
        },
      },
      orderBy: { businessName: 'asc' },
    });
    res.json({ ok: true, data: { vendors }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. VENDOR OS PORTAL (SELF-SERVE ONBOARDING, KYC, SERVICES & QUOTATIONS)
// ============================================================================
v1CommerceRouter.get('/vendor/me', requireAuth, requireVendorOrAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const vendor = await prisma.vendor.findUnique({
      where: { userId: req.user!.sub },
      include: {
        services: { include: { service: true } },
        enquiries: {
          include: {
            event: { select: { id: true, slug: true, titleEn: true, startUtc: true, venueName: true } },
            service: { select: { id: true, name: true, categoryKey: true } },
            hostUser: { select: { name: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        quotations: {
          include: {
            event: { select: { id: true, slug: true, titleEn: true } },
            enquiry: { select: { id: true, brief: true, service: { select: { name: true } } } },
            revisions: { orderBy: { versionNum: 'desc' } },
          },
          orderBy: { updatedAt: 'desc' },
        },
        bookings: {
          include: {
            event: { select: { id: true, slug: true, titleEn: true, startUtc: true, venueName: true } },
            service: { select: { id: true, name: true, categoryKey: true, workspaceKey: true } },
            orders: { include: { payments: true } },
            entitlements: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        payouts: { orderBy: { createdAt: 'desc' } },
        ledgerEntries: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });

    if (!vendor) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'VENDOR_NOT_FOUND', message: 'Vendor profile not found.' } });
    }

    // Also include open marketplace enquiries matching this vendor's services (when vendor is bookingEligible)
    const serviceIds = vendor.services.map((s) => s.serviceId);
    const openPoolEnquiries =
      vendor.bookingEligible && serviceIds.length > 0
        ? await prisma.enquiry.findMany({
            where: {
              vendorId: null,
              serviceId: { in: serviceIds },
              status: { in: ['OPEN', 'QUOTED'] },
            },
            include: {
              event: { select: { id: true, slug: true, titleEn: true, startUtc: true, venueName: true } },
              service: { select: { id: true, name: true, categoryKey: true } },
              hostUser: { select: { name: true, email: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 30,
          })
        : [];

    res.json({
      ok: true,
      data: {
        vendor,
        openPoolEnquiries,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.patch('/vendor/profile', requireAuth, requireVendorOrAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const vendor = await prisma.vendor.findUnique({ where: { userId: req.user!.sub } });
    if (!vendor) return void res.status(404).json({ ok: false, data: null, error: { code: 'VENDOR_NOT_FOUND', message: 'Vendor profile not found.' } });

    const schema = z.object({
      businessName: z.string().trim().min(2).max(120).optional(),
      city: z.string().trim().min(2).max(80).optional(),
      bio: z.string().trim().min(10).max(1000).optional(),
      portfolioUrl: z.string().trim().max(300).optional(),
      kycDocumentRef: z.string().trim().min(4).max(160).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid vendor profile.' } });
    }

    const nextCity = parsed.data.city ?? vendor.city;
    const nextBio = parsed.data.bio ?? vendor.bio;
    const nextKyc = parsed.data.kycDocumentRef ?? vendor.kycDocumentRef;
    const isComplete = Boolean(nextCity.trim() && nextBio.trim().length >= 10 && nextKyc.trim().length >= 4);

    const updated = await prisma.vendor.update({
      where: { id: vendor.id },
      data: {
        ...parsed.data,
        profileStatus: isComplete ? 'COMPLETE' : 'INCOMPLETE',
      },
    });

    res.json({ ok: true, data: { vendor: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.post('/vendor/submit-verification', requireAuth, requireVendorOrAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const vendor = await prisma.vendor.findUnique({ where: { userId: req.user!.sub } });
    if (!vendor) return void res.status(404).json({ ok: false, data: null, error: { code: 'VENDOR_NOT_FOUND', message: 'Vendor profile not found.' } });

    if (vendor.profileStatus !== 'COMPLETE') {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'PROFILE_INCOMPLETE', message: 'Complete your city, bio, and KYC document reference before submitting for verification.' },
      });
    }
    if (vendor.verificationStatus === 'VERIFIED') {
      return void res.json({ ok: true, data: { vendor }, error: null });
    }

    const updated = await prisma.vendor.update({
      where: { id: vendor.id },
      data: { verificationStatus: 'SUBMITTED', rejectionReason: '' },
    });

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'VENDOR_KYC_SUBMITTED',
        metadataJson: JSON.stringify({ vendorId: vendor.id, businessName: vendor.businessName }),
        ipHash: hashIp(req),
      },
    });

    res.json({ ok: true, data: { vendor: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.post('/vendor/services', requireAuth, requireVendorOrAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const vendor = await prisma.vendor.findUnique({ where: { userId: req.user!.sub } });
    if (!vendor) return void res.status(404).json({ ok: false, data: null, error: { code: 'VENDOR_NOT_FOUND', message: 'Vendor profile not found.' } });

    const schema = z.object({
      serviceId: z.string().min(1),
      startingPriceMinor: z.number().int().min(0).max(1_000_000_000),
      currency: z.string().trim().min(3).max(6).default('INR'),
      notes: z.string().trim().max(400).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid service and starting price required.' } });
    }

    const service = await prisma.service.findFirst({ where: { id: parsed.data.serviceId, isActive: true } });
    if (!service) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'SERVICE_NOT_FOUND', message: 'Selected catalog service not found.' } });
    }

    const vendorService = await prisma.vendorService.upsert({
      where: { vendorId_serviceId: { vendorId: vendor.id, serviceId: service.id } },
      create: {
        vendorId: vendor.id,
        serviceId: service.id,
        startingPriceMinor: parsed.data.startingPriceMinor,
        currency: parsed.data.currency,
        notes: parsed.data.notes,
        isActive: true,
      },
      update: {
        startingPriceMinor: parsed.data.startingPriceMinor,
        currency: parsed.data.currency,
        notes: parsed.data.notes,
        isActive: true,
      },
      include: { service: true },
    });

    res.status(201).json({ ok: true, data: { vendorService }, error: null });
  } catch (err) {
    next(err);
  }
});

// Issue Versioned Quotation (Verified & Booking-Eligible Vendors ONLY)
v1CommerceRouter.post('/vendor/quotations', requireAuth, requireVendorOrAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const vendor = await prisma.vendor.findUnique({ where: { userId: req.user!.sub } });
    if (!vendor) return void res.status(404).json({ ok: false, data: null, error: { code: 'VENDOR_NOT_FOUND', message: 'Vendor profile not found.' } });

    if (vendor.verificationStatus !== 'VERIFIED' || !vendor.isActive || !vendor.bookingEligible) {
      return void res.status(403).json({
        ok: false,
        data: null,
        error: {
          code: 'VENDOR_NOT_ELIGIBLE',
          message: 'Your vendor account must be verified and booking-eligible by Super Admin before sending quotations.',
        },
      });
    }

    const schema = z.object({
      enquiryId: z.string().min(1),
      lineItems: z
        .array(
          z.object({
            label: z.string().trim().min(1).max(160),
            amountMinor: z.number().int().min(0),
          })
        )
        .min(1),
      currency: z.string().trim().min(3).max(6).default('INR'),
      terms: z.string().trim().max(1200).default(''),
      validUntilUtc: z.string().datetime().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid quotation.' } });
    }

    const enquiry = await prisma.enquiry.findUnique({ where: { id: parsed.data.enquiryId } });
    if (!enquiry || ['CANCELLED', 'CLOSED'].includes(enquiry.status)) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'ENQUIRY_NOT_FOUND', message: 'Active enquiry not found.' } });
    }
    if (enquiry.vendorId && enquiry.vendorId !== vendor.id) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Enquiry is assigned to another vendor.' } });
    }

    const totalMinor = parsed.data.lineItems.reduce((sum, item) => sum + item.amountMinor, 0);

    const quotation = await prisma.$transaction(async (tx) => {
      const q = await tx.quotation.create({
        data: {
          enquiryId: enquiry.id,
          vendorId: vendor.id,
          eventId: enquiry.eventId,
          currentVersion: 1,
          totalMinor,
          currency: parsed.data.currency,
          validUntilUtc: parsed.data.validUntilUtc ? new Date(parsed.data.validUntilUtc) : null,
          status: 'SENT',
        },
      });
      await tx.quotationRevision.create({
        data: {
          quotationId: q.id,
          versionNum: 1,
          lineItemsJson: JSON.stringify(parsed.data.lineItems),
          totalMinor,
          terms: parsed.data.terms,
          createdById: req.user!.sub,
        },
      });
      await tx.enquiry.update({
        where: { id: enquiry.id },
        data: { status: 'QUOTED', vendorId: enquiry.vendorId || vendor.id },
      });
      return q;
    });

    res.status(201).json({ ok: true, data: { quotation }, error: null });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.post('/vendor/quotations/:id/revisions', requireAuth, requireVendorOrAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const vendor = await prisma.vendor.findUnique({ where: { userId: req.user!.sub } });
    const quotation = await prisma.quotation.findUnique({ where: { id: req.params.id } });
    if (!vendor || !quotation || quotation.vendorId !== vendor.id) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Quotation not found.' } });
    }
    if (['ACCEPTED', 'EXPIRED'].includes(quotation.status)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'IMMUTABLE_QUOTATION', message: 'Accepted or expired quotations cannot be revised.' } });
    }

    const schema = z.object({
      lineItems: z.array(z.object({ label: z.string().trim().min(1).max(160), amountMinor: z.number().int().min(0) })).min(1),
      terms: z.string().trim().max(1200).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Provide revised line items.' } });
    }

    const totalMinor = parsed.data.lineItems.reduce((sum, item) => sum + item.amountMinor, 0);
    const nextVersion = quotation.currentVersion + 1;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.quotationRevision.create({
        data: {
          quotationId: quotation.id,
          versionNum: nextVersion,
          lineItemsJson: JSON.stringify(parsed.data.lineItems),
          totalMinor,
          terms: parsed.data.terms,
          createdById: req.user!.sub,
        },
      });
      return tx.quotation.update({
        where: { id: quotation.id },
        data: { currentVersion: nextVersion, totalMinor, status: 'REVISED' },
      });
    });

    res.status(201).json({ ok: true, data: { quotation: updated, versionNum: nextVersion }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4. HOST COMMERCE, ENQUIRIES, QUOTATION ACCEPTANCE, BOOKINGS & ENTITLEMENTS
// ============================================================================
v1CommerceRouter.get('/events/:eventId/commerce', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'events:read');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Event access denied.' } });
    }

    const [enquiries, quotations, bookings, orders, entitlements] = await Promise.all([
      prisma.enquiry.findMany({
        where: { eventId: access.event.id },
        include: {
          service: { select: { id: true, name: true, categoryKey: true, workspaceKey: true } },
          vendor: { select: { id: true, businessName: true, city: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.quotation.findMany({
        where: { eventId: access.event.id },
        include: {
          vendor: { select: { id: true, businessName: true, city: true } },
          enquiry: { select: { id: true, brief: true, service: { select: { name: true, categoryKey: true } } } },
          revisions: { orderBy: { versionNum: 'desc' } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.booking.findMany({
        where: { eventId: access.event.id },
        include: {
          vendor: { select: { id: true, businessName: true, city: true } },
          service: { select: { id: true, name: true, categoryKey: true, workspaceKey: true } },
          orders: { include: { payments: true, refunds: true } },
          entitlements: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.order.findMany({
        where: { eventId: access.event.id },
        include: { payments: true, refunds: true, ledgerEntries: { orderBy: { createdAt: 'desc' } } },
        orderBy: { createdAt: 'desc' },
      }),
      getEventEntitlementSummary(access.event.id),
    ]);

    res.json({
      ok: true,
      data: {
        enquiries,
        quotations: quotations.map((q) => ({
          ...q,
          revisions: q.revisions.map((r) => ({
            ...r,
            lineItems: safeJsonParse<Array<{ label: string; amountMinor: number }>>(r.lineItemsJson, []),
          })),
        })),
        bookings,
        orders,
        entitlements,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.post('/events/:eventId/enquiries', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'commerce:enquire');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Not authorized to create enquiries for this event.' } });
    }

    const schema = z.object({
      serviceId: z.string().min(1),
      vendorId: z.string().min(1).nullable().optional(),
      brief: z.string().trim().min(5).max(1500),
      budgetMinor: z.number().int().min(0).nullable().optional(),
      preferredDateUtc: z.string().datetime().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid enquiry.' } });
    }

    const service = await prisma.service.findFirst({ where: { id: parsed.data.serviceId, isActive: true } });
    if (!service) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'SERVICE_NOT_FOUND', message: 'Selected service not found.' } });
    }

    if (parsed.data.vendorId) {
      const vendor = await prisma.vendor.findFirst({
        where: { id: parsed.data.vendorId, verificationStatus: 'VERIFIED', isActive: true, bookingEligible: true },
      });
      if (!vendor) {
        return void res.status(400).json({ ok: false, data: null, error: { code: 'VENDOR_NOT_BOOKABLE', message: 'Selected vendor is not verified or booking-eligible.' } });
      }
    }

    const enquiry = await prisma.enquiry.create({
      data: {
        eventId: access.event.id,
        hostUserId: req.user!.sub,
        serviceId: service.id,
        vendorId: parsed.data.vendorId || null,
        brief: parsed.data.brief,
        budgetMinor: parsed.data.budgetMinor ?? null,
        preferredDateUtc: parsed.data.preferredDateUtc ? new Date(parsed.data.preferredDateUtc) : null,
        status: 'OPEN',
      },
      include: { service: true, vendor: true },
    });

    res.status(201).json({ ok: true, data: { enquiry }, error: null });
  } catch (err) {
    next(err);
  }
});

// Accept Quotation -> Creates CONFIRMED Booking + PENDING_PAYMENT Order + Idempotent Workspace Entitlement
v1CommerceRouter.post('/events/:eventId/quotations/:quotationId/accept', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'commerce:enquire');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Not authorized to accept quotations.' } });
    }

    const quotation = await prisma.quotation.findFirst({
      where: { id: req.params.quotationId, eventId: access.event.id },
      include: { enquiry: true, vendor: true },
    });
    if (!quotation) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Quotation not found.' } });
    }
    if (!['SENT', 'REVISED'].includes(quotation.status)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_STATE', message: `Quotation is already ${quotation.status}.` } });
    }
    if (!quotation.vendor.bookingEligible || quotation.vendor.verificationStatus !== 'VERIFIED') {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VENDOR_NOT_ELIGIBLE', message: 'Vendor is no longer booking-eligible.' } });
    }

    const { booking, order } = await prisma.$transaction(async (tx) => {
      await tx.quotation.update({ where: { id: quotation.id }, data: { status: 'ACCEPTED' } });
      await tx.enquiry.update({ where: { id: quotation.enquiryId }, data: { status: 'ACCEPTED' } });

      const createdBooking = await tx.booking.create({
        data: {
          eventId: access.event!.id,
          hostUserId: req.user!.sub,
          vendorId: quotation.vendorId,
          serviceId: quotation.enquiry.serviceId,
          quotationId: quotation.id,
          status: 'CONFIRMED',
          agreedTotalMinor: quotation.totalMinor,
          currency: quotation.currency,
          confirmedAt: new Date(),
          notes: `Accepted quotation v${quotation.currentVersion}`,
        },
      });

      const createdOrder = await tx.order.create({
        data: {
          bookingId: createdBooking.id,
          eventId: access.event!.id,
          userId: req.user!.sub,
          orderNumber: generateOrderNumber(),
          amountMinor: quotation.totalMinor,
          currency: quotation.currency,
          status: quotation.totalMinor === 0 ? 'PAID' : 'PENDING_PAYMENT',
        },
      });

      return { booking: createdBooking, order: createdOrder };
    });

    // Idempotent booking-based entitlement grant
    const entitlement = await grantEntitlementForBooking(booking.id);

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'QUOTATION_ACCEPTED_BOOKING_CONFIRMED',
        metadataJson: JSON.stringify({
          eventId: access.event.id,
          bookingId: booking.id,
          orderNumber: order.orderNumber,
          workspaceUnlocked: entitlement.workspaceKey,
        }),
        ipHash: hashIp(req),
      },
    });

    res.status(201).json({
      ok: true,
      data: { booking, order, entitlement },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.post('/events/:eventId/quotations/:quotationId/reject', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'commerce:enquire');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Not authorized.' } });
    }
    const updated = await prisma.quotation.updateMany({
      where: { id: req.params.quotationId, eventId: access.event.id, status: { in: ['SENT', 'REVISED'] } },
      data: { status: 'REJECTED' },
    });
    if (updated.count === 0) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Pending quotation not found.' } });
    }
    res.json({ ok: true, data: { rejected: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// Cancel Booking -> Revokes ONLY that booking's workspace entitlement (Invitations/RSVP stay untouched)
v1CommerceRouter.post('/events/:eventId/bookings/:bookingId/cancel', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'commerce:enquire');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Not authorized.' } });
    }

    const booking = await prisma.booking.findFirst({
      where: { id: req.params.bookingId, eventId: access.event.id },
    });
    if (!booking) return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Booking not found.' } });

    const reason = String(req.body?.reason || 'Cancelled by host').trim().slice(0, 240);

    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED', cancelledAt: new Date(), notes: reason },
    });
    await prisma.order.updateMany({
      where: { bookingId: booking.id, status: 'PENDING_PAYMENT' },
      data: { status: 'CANCELLED' },
    });

    const revokedCount = await revokeEntitlementsForBooking(booking.id, reason);

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'BOOKING_CANCELLED_ENTITLEMENT_REVOKED',
        metadataJson: JSON.stringify({ bookingId: booking.id, revokedCount, reason }),
        ipHash: hashIp(req),
      },
    });

    res.json({ ok: true, data: { cancelled: true, revokedEntitlements: revokedCount }, error: null });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.get('/events/:eventId/entitlements', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'events:read');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const summary = await getEventEntitlementSummary(access.event.id);
    res.json({ ok: true, data: summary, error: null });
  } catch (err) {
    next(err);
  }
});

v1CommerceRouter.post('/events/:eventId/entitlements/check', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const workspaceKey = String(req.body?.workspaceKey || '').trim();
    if (!workspaceKey) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'workspaceKey required.' } });
    }
    const result = await checkWorkspaceEntitlement({
      eventId: req.params.eventId,
      userId: req.user!.sub,
      userRole: req.user!.role,
      workspaceKey,
    });
    res.status(result.allowed ? 200 : 403).json({
      ok: result.allowed,
      data: result,
      error: result.allowed ? null : { code: 'ENTITLEMENT_REQUIRED', message: result.reason },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 5. SIGNED PAYMENT PROVIDER WEBHOOK (HMAC VERIFIED + ANTI-REPLAY IDEMPOTENT)
// ============================================================================
v1CommerceRouter.post('/webhooks/payments/:provider', async (req, res, next) => {
  try {
    const provider = String(req.params.provider || '').toUpperCase();
    if (!['RAZORPAY', 'STRIPE'].includes(provider)) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'UNSUPPORTED_PROVIDER', message: 'Unsupported payment provider.' } });
    }

    const secret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
    if (!secret) {
      return void res.status(503).json({
        ok: false,
        data: null,
        error: { code: 'WEBHOOK_SECRET_UNCONFIGURED', message: 'PAYMENT_WEBHOOK_SECRET must be configured on the server before accepting webhooks.' },
      });
    }

    const signatureHeader = String(
      req.headers['x-starvnt-signature'] || req.headers['x-razorpay-signature'] || req.headers['stripe-signature'] || ''
    ).trim();
    const rawPayload = JSON.stringify(req.body || {});
    const expectedSig = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');

    const sigBuf = Buffer.from(signatureHeader, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (!signatureHeader || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return void res.status(401).json({ ok: false, data: null, error: { code: 'INVALID_SIGNATURE', message: 'Webhook HMAC signature verification failed.' } });
    }

    const schema = z.object({
      eventId: z.string().min(4).max(120),
      orderNumber: z.string().min(4).max(60),
      providerRef: z.string().min(2).max(120),
      amountMinor: z.number().int().positive(),
      currency: z.string().trim().min(3).max(6).default('INR'),
      status: z.enum(['VERIFIED', 'FAILED']).default('VERIFIED'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_WEBHOOK_PAYLOAD', message: 'Malformed payment webhook payload.' } });
    }

    // Anti-replay check via unique providerEventId
    const existingPayment = await prisma.payment.findUnique({ where: { providerEventId: parsed.data.eventId } });
    if (existingPayment) {
      return void res.json({ ok: true, data: { duplicateReplayIgnored: true, paymentId: existingPayment.id }, error: null });
    }

    const order = await prisma.order.findUnique({
      where: { orderNumber: parsed.data.orderNumber },
      include: { booking: true, payments: { where: { status: 'VERIFIED' } } },
    });
    if (!order) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'ORDER_NOT_FOUND', message: 'Order not found.' } });
    }

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          orderId: order.id,
          provider,
          providerEventId: parsed.data.eventId,
          providerRef: parsed.data.providerRef,
          amountMinor: parsed.data.amountMinor,
          currency: parsed.data.currency,
          status: parsed.data.status,
          verificationMode: 'WEBHOOK_HMAC',
          verifiedAt: parsed.data.status === 'VERIFIED' ? new Date() : null,
          proofNote: `Verified via ${provider} HMAC webhook (${parsed.data.eventId})`,
        },
      });

      if (parsed.data.status === 'VERIFIED') {
        const previouslyPaid = order.payments.reduce((s, p) => s + p.amountMinor, 0);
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
            currency: parsed.data.currency,
            reference: parsed.data.providerRef,
            notes: `Webhook verified payment (${provider})`,
          },
        });
      }
      return payment;
    });

    res.status(201).json({ ok: true, data: { payment: result }, error: null });
  } catch (err) {
    next(err);
  }
});
