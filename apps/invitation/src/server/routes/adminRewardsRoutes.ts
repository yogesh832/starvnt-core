import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.ts';
import {
  requireAuth,
  requireSuperAdmin,
  type AuthenticatedRequest,
} from '../authMiddleware.ts';
import { safeJsonParse } from '../validationService.ts';
import { escapeSafeCsvCell, verifyCouponQrPayload } from '../rewardsCrypto.ts';
import { generateAdminCouponCodes } from '../services/couponEngineService.ts';

export const adminRewardsRouter = Router();
adminRewardsRouter.use(requireAuth, requireSuperAdmin);

const DEFAULT_CAMPAIGN_KEY = 'starvnt-office-lucky-coupon-2026';

const ALLOWED_CLAIM_TRANSITIONS: Record<string, string[]> = {
  CLAIMED: ['VERIFICATION_PENDING', 'VERIFIED', 'CANCELLED', 'EXPIRED'],
  OFFICE_VISIT_REQUESTED: ['VERIFICATION_PENDING', 'VERIFIED', 'CANCELLED', 'EXPIRED'],
  VERIFICATION_PENDING: ['VERIFIED', 'CANCELLED', 'EXPIRED'],
  VERIFIED: ['REWARD_ASSIGNED', 'REDEEMED', 'CANCELLED'],
  REWARD_ASSIGNED: ['REDEEMED', 'CANCELLED'],
  REDEEMED: [],
  EXPIRED: [],
  CANCELLED: [],
};

// ============================================================================
// 1. ADMIN REWARDS OVERVIEW + LIVE AGGREGATED FUNNEL METRICS
// ============================================================================
adminRewardsRouter.get('/overview', async (_req, res, next) => {
  try {
    const campaign = await prisma.rewardCampaign.findFirst({
      where: { campaignKey: DEFAULT_CAMPAIGN_KEY },
      include: {
        offers: { orderBy: { sortOrder: 'asc' } },
      },
    });

    if (!campaign) {
      return void res.json({
        ok: true,
        data: { campaign: null, claims: [], visits: [], inquiries: [], auditLogs: [], metrics: null },
        error: null,
      });
    }

    const [
      claims,
      visits,
      inquiries,
      auditLogs,
      registeredCustomers,
      welcomeSeenCount,
      freeInvitationsCreated,
      freeInvitationsPublished,
      confirmedBookings,
    ] = await Promise.all([
      prisma.couponClaim.findMany({
        where: { campaignId: campaign.id },
        include: {
          user: { select: { id: true, name: true, email: true, phoneE164: true } },
          offer: { select: { id: true, offerKey: true, title: true, badgeText: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
      prisma.officeVisitRequest.findMany({
        where: { campaignId: campaign.id },
        include: {
          user: { select: { id: true, name: true, email: true } },
          couponClaim: { select: { id: true, claimReference: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
      prisma.rewardInquiry.findMany({
        where: { campaignId: campaign.id },
        include: {
          user: { select: { id: true, name: true, email: true } },
          couponClaim: { select: { id: true, claimReference: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
      prisma.rewardAuditLog.findMany({
        where: { campaignId: campaign.id },
        orderBy: { createdAt: 'desc' },
        take: 80,
      }),
      prisma.user.count({ where: { role: 'CLIENT', archivedAt: null } }),
      prisma.user.count({ where: { welcomeRewardsSeenAt: { not: null } } }),
      prisma.event.count(),
      prisma.event.count({ where: { status: 'PUBLISHED' } }),
      prisma.booking.count({ where: { status: 'CONFIRMED' } }),
    ]);

    const pendingClaims = claims.filter((c) =>
      ['CLAIMED', 'OFFICE_VISIT_REQUESTED', 'VERIFICATION_PENDING'].includes(c.status),
    ).length;
    const verifiedClaims = claims.filter((c) =>
      ['VERIFIED', 'REWARD_ASSIGNED', 'REDEEMED'].includes(c.status),
    ).length;
    const redeemedClaims = claims.filter((c) => c.status === 'REDEEMED').length;
    const confirmedVisits = visits.filter((v) => ['CONFIRMED', 'VISITED'].includes(v.status)).length;

    const [couponCodes, couponApplications, welcomeCompletedCount, welcomeSkippedCount] = await Promise.all([
      prisma.couponCode.findMany({
        where: { campaignId: campaign.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.couponApplication.findMany({
        where: { campaignId: campaign.id },
        include: {
          user: { select: { id: true, name: true, email: true, phoneE164: true } },
          couponCode: { select: { id: true, codePreview: true, couponType: true, title: true } },
        },
        orderBy: { appliedAt: 'desc' },
        take: 100,
      }),
      prisma.rewardAuditLog.count({
        where: { campaignId: campaign.id, action: 'WELCOME_REWARDS_COMPLETED' },
      }),
      prisma.rewardAuditLog.count({
        where: { campaignId: campaign.id, action: 'WELCOME_REWARDS_SKIPPED' },
      }),
    ]);

    const inquiriesBySource: Record<string, number> = {};
    for (const inq of inquiries) {
      inquiriesBySource[inq.leadSource] = (inquiriesBySource[inq.leadSource] || 0) + 1;
    }

    res.json({
      ok: true,
      data: {
        campaign: {
          ...campaign,
          redemptionInstructions: safeJsonParse<string[]>(campaign.redemptionInstructionsJson, []),
          eligibilityRules: safeJsonParse<string[]>(campaign.eligibilityRulesJson, []),
          emiInformation: safeJsonParse<Record<string, unknown>>(campaign.emiInformationJson, {}),
          offers: campaign.offers.map((o) => ({
            ...o,
            termsBullets: safeJsonParse<string[]>(o.termsBulletsJson, []),
            destinations: safeJsonParse<string[]>(o.destinationsJson, []),
          })),
        },
        claims,
        couponCodes,
        couponApplications,
        visits,
        inquiries,
        auditLogs,
        metrics: {
          registeredCustomers,
          welcomeSeenCount,
          welcomeCompletedCount,
          welcomeSkippedCount,
          totalClaims: claims.length,
          totalAppliedCodes: couponApplications.length,
          pendingClaims,
          verifiedClaims,
          redeemedClaims,
          officeVisitRequests: visits.length,
          confirmedVisits,
          totalInquiries: inquiries.length,
          inquiriesBySource,
          confirmedBookings,
          freeInvitationsCreated,
          freeInvitationsPublished,
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. APPROVE / ACTIVATE / UPDATE CAMPAIGN CONFIGURATION
// ============================================================================
adminRewardsRouter.patch('/campaigns/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      campaignStatus: z.enum(['PENDING_APPROVAL', 'ACTIVE', 'PAUSED', 'ENDED']).optional(),
      adminApproved: z.boolean().optional(),
      campaignStartAt: z.string().nullable().optional(),
      campaignEndAt: z.string().nullable().optional(),
      totalCouponInventory: z.number().int().min(1).max(100000).nullable().optional(),
      guaranteedGiftApproved: z.boolean().optional(),
      officeVisitRequired: z.boolean().optional(),
      digitalScratchAuthorized: z.boolean().optional(),
      eligibilityRules: z.array(z.string().trim().min(2).max(300)).max(15).optional(),
      termsMarkdown: z.string().trim().max(10000).optional(),
      termsVersion: z.string().trim().min(1).max(20).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid campaign update.' },
      });
    }

    const campaign = await prisma.rewardCampaign.findUnique({ where: { id: String(req.params.id || '') } });
    if (!campaign) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Campaign not found.' },
      });
    }

    const nextApproved = parsed.data.adminApproved ?? campaign.adminApproved;
    const nextStatus = parsed.data.campaignStatus ?? campaign.campaignStatus;

    if (nextStatus === 'ACTIVE' && !nextApproved) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: {
          code: 'APPROVAL_REQUIRED',
          message: 'Super Admin approval must be enabled before activating office-based claims.',
        },
      });
    }

    const updated = await prisma.rewardCampaign.update({
      where: { id: campaign.id },
      data: {
        campaignStatus: nextStatus,
        adminApproved: nextApproved,
        approvedByUserId: nextApproved ? req.user!.sub : campaign.approvedByUserId,
        approvedAt: nextApproved && !campaign.approvedAt ? new Date() : campaign.approvedAt,
        campaignStartAt:
          parsed.data.campaignStartAt !== undefined
            ? parsed.data.campaignStartAt
              ? new Date(parsed.data.campaignStartAt)
              : null
            : undefined,
        campaignEndAt:
          parsed.data.campaignEndAt !== undefined
            ? parsed.data.campaignEndAt
              ? new Date(parsed.data.campaignEndAt)
              : null
            : undefined,
        totalCouponInventory:
          parsed.data.totalCouponInventory !== undefined ? parsed.data.totalCouponInventory : undefined,
        guaranteedGiftApproved: parsed.data.guaranteedGiftApproved,
        officeVisitRequired: parsed.data.officeVisitRequired,
        digitalScratchAuthorized: parsed.data.digitalScratchAuthorized,
        eligibilityRulesJson: parsed.data.eligibilityRules
          ? JSON.stringify(parsed.data.eligibilityRules)
          : undefined,
        termsMarkdown: parsed.data.termsMarkdown,
        termsVersion: parsed.data.termsVersion,
      },
    });

    await prisma.rewardAuditLog.create({
      data: {
        campaignId: campaign.id,
        actorUserId: req.user!.sub,
        actorRole: 'SUPER_ADMIN',
        action: 'CAMPAIGN_UPDATED',
        fromStatus: campaign.campaignStatus,
        toStatus: updated.campaignStatus,
        detailsJson: JSON.stringify({
          adminApproved: updated.adminApproved,
          totalCouponInventory: updated.totalCouponInventory,
          digitalScratchAuthorized: updated.digitalScratchAuthorized,
        }),
      },
    });

    res.json({ ok: true, data: { campaign: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. MANAGE REWARD OFFER INVENTORY & RULES
// ============================================================================
adminRewardsRouter.patch('/offers/:offerId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      couponInventory: z.number().int().min(0).max(50000).nullable().optional(),
      isActive: z.boolean().optional(),
      discountSummary: z.string().trim().min(3).max(240).optional(),
      eligibilityNotes: z.string().trim().max(800).optional(),
      termsBullets: z.array(z.string().trim().min(2).max(300)).max(10).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid offer update.' },
      });
    }

    const offer = await prisma.rewardOffer.findUnique({ where: { id: String(req.params.offerId || '') } });
    if (!offer) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Reward offer not found.' },
      });
    }

    const updated = await prisma.rewardOffer.update({
      where: { id: offer.id },
      data: {
        couponInventory: parsed.data.couponInventory !== undefined ? parsed.data.couponInventory : undefined,
        isActive: parsed.data.isActive,
        discountSummary: parsed.data.discountSummary,
        eligibilityNotes: parsed.data.eligibilityNotes,
        termsBulletsJson: parsed.data.termsBullets ? JSON.stringify(parsed.data.termsBullets) : undefined,
      },
    });

    await prisma.rewardAuditLog.create({
      data: {
        campaignId: offer.campaignId,
        actorUserId: req.user!.sub,
        actorRole: 'SUPER_ADMIN',
        action: 'OFFER_UPDATED',
        detailsJson: JSON.stringify({
          offerKey: offer.offerKey,
          couponInventory: updated.couponInventory,
          isActive: updated.isActive,
        }),
      },
    });

    res.json({ ok: true, data: { offer: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4. VERIFY SIGNED QR PAYLOAD AT OFFICE (READ-ONLY LOOKUP — NO AUTO-REDEEM)
// ============================================================================
adminRewardsRouter.post('/verify-qr', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      qrOrReference: z.string().trim().min(4).max(300),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Enter a signed QR payload or SV-LC claim reference.' },
      });
    }

    const input = parsed.data.qrOrReference;
    let claimReference = input;
    let signatureVerified = false;

    if (input.startsWith('SVLC1|')) {
      const check = verifyCouponQrPayload(input);
      if (!check.valid || !check.claimReference) {
        return void res.status(400).json({
          ok: false,
          data: null,
          error: { code: 'INVALID_QR_SIGNATURE', message: 'QR signature verification failed. Do not honor tampered passes.' },
        });
      }
      claimReference = check.claimReference;
      signatureVerified = true;
    }

    const claim = await prisma.couponClaim.findUnique({
      where: { claimReference },
      include: {
        user: { select: { id: true, name: true, email: true, phoneE164: true } },
        offer: { select: { id: true, offerKey: true, title: true, badgeText: true } },
        officeVisits: { orderBy: { createdAt: 'desc' }, take: 3 },
      },
    });

    if (!claim) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'CLAIM_NOT_FOUND', message: 'No Lucky Coupon found matching that reference.' },
      });
    }

    res.json({
      ok: true,
      data: {
        signatureVerified,
        claim,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 5. AUTHORIZED STAFF CLAIM VERIFICATION, REWARD ASSIGNMENT & REDEMPTION
// ============================================================================
adminRewardsRouter.post('/claims/:claimId/transition', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      nextStatus: z.enum(['VERIFICATION_PENDING', 'VERIFIED', 'REWARD_ASSIGNED', 'REDEEMED', 'CANCELLED', 'EXPIRED']),
      assignedRewardTitle: z.string().trim().max(180).optional(),
      assignedRewardNotes: z.string().trim().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid transition.' },
      });
    }

    const claimId = String(req.params.claimId || '');
    const result = await prisma.$transaction(async (tx) => {
      const claim = await tx.couponClaim.findUnique({ where: { id: claimId } });
      if (!claim) {
        return { errorStatus: 404, code: 'NOT_FOUND', message: 'Coupon claim not found.' };
      }

      if (claim.status === 'REDEEMED') {
        return {
          errorStatus: 409,
          code: 'ALREADY_REDEEMED',
          message: 'This Lucky Coupon has already been redeemed and cannot be reused.',
        };
      }

      const allowed = ALLOWED_CLAIM_TRANSITIONS[claim.status] || [];
      if (!allowed.includes(parsed.data.nextStatus)) {
        return {
          errorStatus: 409,
          code: 'INVALID_STATUS_TRANSITION',
          message: `Cannot transition coupon from ${claim.status} to ${parsed.data.nextStatus}.`,
        };
      }

      if (parsed.data.nextStatus === 'REWARD_ASSIGNED' && !parsed.data.assignedRewardTitle?.trim()) {
        return {
          errorStatus: 400,
          code: 'REWARD_TITLE_REQUIRED',
          message: 'Provide the verified scratch-card reward title before marking REWARD_ASSIGNED.',
        };
      }

      const now = new Date();
      const updated = await tx.couponClaim.update({
        where: { id: claim.id },
        data: {
          status: parsed.data.nextStatus,
          officeVerifiedAt:
            parsed.data.nextStatus === 'VERIFIED' && !claim.officeVerifiedAt ? now : claim.officeVerifiedAt,
          officeVerifiedByUserId:
            parsed.data.nextStatus === 'VERIFIED' ? req.user!.sub : claim.officeVerifiedByUserId,
          assignedRewardTitle:
            parsed.data.assignedRewardTitle !== undefined
              ? parsed.data.assignedRewardTitle.trim()
              : claim.assignedRewardTitle,
          assignedRewardNotes:
            parsed.data.assignedRewardNotes !== undefined
              ? parsed.data.assignedRewardNotes.trim()
              : claim.assignedRewardNotes,
          redeemedAt: parsed.data.nextStatus === 'REDEEMED' ? now : claim.redeemedAt,
          redeemedByUserId: parsed.data.nextStatus === 'REDEEMED' ? req.user!.sub : claim.redeemedByUserId,
        },
        include: {
          user: { select: { id: true, name: true, email: true } },
          offer: { select: { id: true, offerKey: true, title: true, badgeText: true } },
        },
      });

      await tx.rewardAuditLog.create({
        data: {
          campaignId: claim.campaignId,
          couponClaimId: claim.id,
          actorUserId: req.user!.sub,
          actorRole: 'SUPER_ADMIN',
          action: `CLAIM_${parsed.data.nextStatus}`,
          fromStatus: claim.status,
          toStatus: updated.status,
          detailsJson: JSON.stringify({
            claimReference: claim.claimReference,
            assignedRewardTitle: updated.assignedRewardTitle,
          }),
        },
      });

      return { claim: updated };
    });

    if ('errorStatus' in result && result.errorStatus) {
      return void res.status(result.errorStatus).json({
        ok: false,
        data: null,
        error: { code: result.code, message: result.message },
      });
    }

    res.json({ ok: true, data: { claim: result.claim }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 6. CONFIRM / COMPLETE OFFICE VISIT REQUEST
// ============================================================================
adminRewardsRouter.patch('/visits/:visitId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      status: z.enum(['REQUESTED', 'CONFIRMED', 'VISITED', 'CANCELLED']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid visit status.' },
      });
    }

    const visit = await prisma.officeVisitRequest.findUnique({ where: { id: String(req.params.visitId || '') } });
    if (!visit) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Office visit request not found.' },
      });
    }

    const updated = await prisma.officeVisitRequest.update({
      where: { id: visit.id },
      data: {
        status: parsed.data.status,
        confirmedByUserId: ['CONFIRMED', 'VISITED'].includes(parsed.data.status)
          ? req.user!.sub
          : visit.confirmedByUserId,
        confirmedAt:
          parsed.data.status === 'CONFIRMED' && !visit.confirmedAt ? new Date() : visit.confirmedAt,
      },
    });

    await prisma.rewardAuditLog.create({
      data: {
        campaignId: visit.campaignId,
        couponClaimId: visit.couponClaimId,
        actorUserId: req.user!.sub,
        actorRole: 'SUPER_ADMIN',
        action: `OFFICE_VISIT_${parsed.data.status}`,
        fromStatus: visit.status,
        toStatus: updated.status,
        detailsJson: JSON.stringify({ visitId: visit.id }),
      },
    });

    res.json({ ok: true, data: { visit: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 7. EXPORT CAMPAIGN REPORT AS FORMULA-SAFE CSV
// ============================================================================
adminRewardsRouter.get('/export.csv', async (_req, res, next) => {
  try {
    const campaign = await prisma.rewardCampaign.findFirst({
      where: { campaignKey: DEFAULT_CAMPAIGN_KEY },
    });
    if (!campaign) {
      return void res.status(404).send('Campaign not found');
    }

    const claims = await prisma.couponClaim.findMany({
      where: { campaignId: campaign.id },
      include: {
        user: { select: { name: true, email: true, phoneE164: true } },
        offer: { select: { offerKey: true, badgeText: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const header = [
      'Claim Reference',
      'Status',
      'Customer Name',
      'Customer Email',
      'Phone',
      'Selected Offer',
      'Assigned Reward',
      'Claimed At',
      'Office Verified At',
      'Redeemed At',
    ];

    const rows = claims.map((c) => [
      c.claimReference,
      c.status,
      c.user.name,
      c.user.email,
      c.user.phoneE164 || '',
      `${c.offer.badgeText} ${c.offer.title}`,
      c.assignedRewardTitle || '',
      c.createdAt.toISOString(),
      c.officeVerifiedAt ? c.officeVerifiedAt.toISOString() : '',
      c.redeemedAt ? c.redeemedAt.toISOString() : '',
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map((cell) => escapeSafeCsvCell(cell)).join(','))
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="starvnt-welcome-rewards-report.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 8. STARVNT COUPON COMMAND CENTER — GENERATE, MANAGE & REDEEM COUPON CODES
// ============================================================================
adminRewardsRouter.post('/codes', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      quantity: z.number().int().min(1).max(50).optional().default(1),
      customCode: z.string().trim().min(4).max(40).optional(),
      prefix: z.string().trim().max(8).optional().default('SV'),
      couponType: z
        .enum(['LUCKY_COUPON', 'PERCENTAGE', 'FIXED_AMOUNT', 'FREE_SERVICE', 'SPECIAL_PACKAGE', 'OFFICE_VOUCHER'])
        .optional()
        .default('LUCKY_COUPON'),
      title: z.string().trim().min(3).max(140),
      rewardDescription: z.string().trim().max(500).optional().default(''),
      eligibleCategories: z.array(z.string().trim().min(1).max(60)).max(15).optional().default([]),
      discountType: z.enum(['NONE', 'PERCENT', 'FIXED_MINOR']).optional().default('NONE'),
      discountValue: z.number().int().min(0).max(500000000).optional().default(0),
      maximumDiscountMinor: z.number().int().min(0).max(500000000).nullable().optional(),
      minBookingMinor: z.number().int().min(0).max(500000000).nullable().optional(),
      validFrom: z.string().nullable().optional(),
      validUntil: z.string().nullable().optional(),
      usageLimit: z.number().int().min(1).max(10000).optional().default(1),
      officeVerificationRequired: z.boolean().optional().default(true),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid coupon code specification.' },
      });
    }

    if (parsed.data.discountType === 'PERCENT' && parsed.data.discountValue > 100) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'INVALID_DISCOUNT', message: 'Percentage discount cannot exceed 100%.' },
      });
    }

    const campaign = await prisma.rewardCampaign.findFirst({
      where: { campaignKey: DEFAULT_CAMPAIGN_KEY },
    });
    if (!campaign) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'CAMPAIGN_NOT_FOUND', message: 'Rewards campaign not found.' },
      });
    }

    const { issuedCodes } = await generateAdminCouponCodes({
      campaignId: campaign.id,
      adminUserId: req.user!.sub,
      quantity: parsed.data.quantity,
      customCode: parsed.data.customCode,
      prefix: parsed.data.prefix,
      couponType: parsed.data.couponType,
      title: parsed.data.title,
      rewardDescription: parsed.data.rewardDescription,
      eligibleCategories: parsed.data.eligibleCategories,
      discountType: parsed.data.discountType,
      discountValue: parsed.data.discountValue,
      maximumDiscountMinor: parsed.data.maximumDiscountMinor ?? null,
      minBookingMinor: parsed.data.minBookingMinor ?? null,
      validFrom: parsed.data.validFrom ? new Date(parsed.data.validFrom) : null,
      validUntil: parsed.data.validUntil ? new Date(parsed.data.validUntil) : null,
      usageLimit: parsed.data.usageLimit,
      officeVerificationRequired: parsed.data.officeVerificationRequired,
      termsVersion: campaign.termsVersion,
    });

    res.status(201).json({
      ok: true,
      data: {
        issuedCodes: issuedCodes.map((c) => ({
          id: c.id,
          code: c.rawCode,
          preview: c.codePreview,
          rawCode: c.rawCode,
          codePreview: c.codePreview,
        })),
        note: 'Store or distribute these codes securely now. Only keyed cryptographic digests and masked previews are retained in the database.',
      },
      error: null,
    });
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'P2002') {
      return void res.status(409).json({
        ok: false,
        data: null,
        error: { code: 'DUPLICATE_CODE', message: 'A coupon code with that exact value already exists.' },
      });
    }
    next(err);
  }
});

adminRewardsRouter.patch('/codes/:codeId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      isActive: z.boolean().optional(),
      usageLimit: z.number().int().min(1).max(10000).optional(),
      validUntil: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid coupon code update.' },
      });
    }

    const code = await prisma.couponCode.findUnique({ where: { id: String(req.params.codeId || '') } });
    if (!code) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Coupon code record not found.' },
      });
    }

    const updated = await prisma.couponCode.update({
      where: { id: code.id },
      data: {
        isActive: parsed.data.isActive,
        usageLimit: parsed.data.usageLimit,
        validUntil:
          parsed.data.validUntil !== undefined
            ? parsed.data.validUntil
              ? new Date(parsed.data.validUntil)
              : null
            : undefined,
      },
    });

    res.json({ ok: true, data: { code: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

adminRewardsRouter.post('/applications/:appId/transition', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      nextStatus: z.enum(['VERIFIED', 'REWARD_ASSIGNED', 'REDEEMED', 'REVOKED']),
      assignedRewardTitle: z.string().trim().max(180).optional(),
      assignedRewardNotes: z.string().trim().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid application status transition.' },
      });
    }

    const appId = String(req.params.appId || '');
    const app = await prisma.couponApplication.findUnique({ where: { id: appId } });
    if (!app) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Coupon application not found.' },
      });
    }
    if (app.status === 'REDEEMED') {
      return void res.status(409).json({
        ok: false,
        data: null,
        error: { code: 'ALREADY_REDEEMED', message: 'This applied coupon has already been redeemed.' },
      });
    }

    const now = new Date();
    const updated = await prisma.couponApplication.update({
      where: { id: app.id },
      data: {
        status: parsed.data.nextStatus,
        verifiedAt: parsed.data.nextStatus === 'VERIFIED' && !app.verifiedAt ? now : app.verifiedAt,
        verifiedByUserId: parsed.data.nextStatus === 'VERIFIED' ? req.user!.sub : app.verifiedByUserId,
        redeemedAt: parsed.data.nextStatus === 'REDEEMED' ? now : app.redeemedAt,
        redeemedByUserId: parsed.data.nextStatus === 'REDEEMED' ? req.user!.sub : app.redeemedByUserId,
        assignedRewardTitle: parsed.data.assignedRewardTitle ?? app.assignedRewardTitle,
        assignedRewardNotes: parsed.data.assignedRewardNotes ?? app.assignedRewardNotes,
      },
    });

    await prisma.rewardAuditLog.create({
      data: {
        campaignId: app.campaignId,
        actorUserId: req.user!.sub,
        actorRole: 'SUPER_ADMIN',
        action: `APPLICATION_${parsed.data.nextStatus}`,
        fromStatus: app.status,
        toStatus: updated.status,
        detailsJson: JSON.stringify({ applicationId: app.id }),
      },
    });

    res.json({ ok: true, data: { application: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

