import { prisma } from '../db.ts';
import {
  generateAuthorizedCouponCode,
  hashCouponCode,
  maskCouponCode,
  normalizeCouponCodeInput,
  verifyCouponQrPayload,
} from '../rewardsCrypto.ts';
import { safeJsonParse } from '../validationService.ts';

export type CouponValidationStatusCode =
  | 'VALID'
  | 'ALREADY_APPLIED'
  | 'INVALID'
  | 'EXPIRED'
  | 'NOT_YET_ACTIVE'
  | 'NOT_ELIGIBLE'
  | 'CAMPAIGN_UNAVAILABLE'
  | 'REDEEMED'
  | 'PUBLIC_CAMPAIGN_QR';

export interface CouponDiscountComputation {
  originalAmountMinor: number;
  discountAmountMinor: number;
  finalPayableMinor: number;
  currency: string;
}

export interface CouponValidationOutcome {
  valid: boolean;
  statusCode: CouponValidationStatusCode;
  message: string;
  sourceKind?: 'COUPON_CODE' | 'LUCKY_CLAIM';
  coupon?: {
    id: string;
    campaignId: string;
    campaignName: string;
    maskedReference: string;
    couponType: string;
    title: string;
    status: string;
    officeVerificationRequired: boolean;
    eligibleCategories: string[];
    rewardDescription: string;
    assignedRewardTitle: string | null;
    validFrom: string | null;
    validUntil: string | null;
    termsVersion: string;
    discountType: string;
    discountValue: number;
    maximumDiscountMinor: number | null;
    minBookingMinor: number | null;
    discountPreview?: CouponDiscountComputation;
  };
}

/**
 * Pure server-side discount computation in integer minor units (paise).
 * Guarantees payable amounts are never negative and discounts never exceed approved caps.
 */
export function computeAuthorizedDiscountMinor(params: {
  originalAmountMinor: number;
  discountType: string;
  discountValue: number;
  maximumDiscountMinor: number | null;
  minBookingMinor: number | null;
}): { eligible: boolean; reason?: string; computation: CouponDiscountComputation } {
  const original = Math.max(0, Math.round(params.originalAmountMinor));
  // Never apply event-service coupons to ₹0 free digital invitations
  if (original === 0) {
    return {
      eligible: false,
      reason: 'Free digital invitations are already ₹0 and do not require a paid service coupon.',
      computation: {
        originalAmountMinor: 0,
        discountAmountMinor: 0,
        finalPayableMinor: 0,
        currency: 'INR',
      },
    };
  }

  if (params.minBookingMinor != null && original < params.minBookingMinor) {
    return {
      eligible: false,
      reason: `Minimum eligible service booking of ₹${Math.round(params.minBookingMinor / 100).toLocaleString('en-IN')} is required for this coupon.`,
      computation: {
        originalAmountMinor: original,
        discountAmountMinor: 0,
        finalPayableMinor: original,
        currency: 'INR',
      },
    };
  }

  let discount = 0;
  if (params.discountType === 'PERCENT') {
    const pct = Math.min(100, Math.max(0, params.discountValue));
    discount = Math.floor((original * pct) / 100);
  } else if (params.discountType === 'FIXED_MINOR') {
    discount = Math.max(0, params.discountValue);
  }

  if (params.maximumDiscountMinor != null && discount > params.maximumDiscountMinor) {
    discount = params.maximumDiscountMinor;
  }
  if (discount > original) {
    discount = original;
  }

  return {
    eligible: true,
    computation: {
      originalAmountMinor: original,
      discountAmountMinor: discount,
      finalPayableMinor: Math.max(0, original - discount),
      currency: 'INR',
    },
  };
}

/**
 * Authoritative single validation engine for Welcome Rewards 4.0.
 * Checks both admin-issued CouponCodes (by keyed HMAC digest) and customer Lucky Coupon Claims
 * (by SV-LC reference or signed SVLC1|... QR payload).
 * Never reveals another customer's identity or private coupon ownership.
 */
export async function validateCouponForUser(params: {
  rawCode: string;
  userId: string;
  serviceCategory?: string;
  bookingAmountMinor?: number;
}): Promise<CouponValidationOutcome> {
  const normalized = normalizeCouponCodeInput(params.rawCode);
  if (!normalized || normalized.length < 4 || normalized.length > 180) {
    return {
      valid: false,
      statusCode: 'INVALID',
      message: 'This coupon code could not be verified. Please check the code and try again.',
    };
  }

  // Distinguish public campaign URLs / marketing QR codes from private redeemable coupons
  if (/^https?:\/\//i.test(normalized) || normalized.includes('starvnt.com/welcome-rewards')) {
    return {
      valid: false,
      statusCode: 'PUBLIC_CAMPAIGN_QR',
      message:
        'This is a public STARVNT campaign QR link. Claim your personal Lucky Coupon below or enter a private coupon code to apply it to your account.',
    };
  }

  // 1) Check signed QR payload (SVLC1|...) or SV-LC-... customer Lucky Coupon claim
  let claimLookupRef: string | null = null;
  if (normalized.startsWith('SVLC1|')) {
    const qr = verifyCouponQrPayload(normalized);
    if (!qr.valid || !qr.claimReference) {
      return {
        valid: false,
        statusCode: 'INVALID',
        message: 'This coupon QR signature could not be verified. Please check the code and try again.',
      };
    }
    claimLookupRef = qr.claimReference;
  } else if (normalized.startsWith('SV-LC-')) {
    claimLookupRef = normalized;
  }

  if (claimLookupRef) {
    const claim = await prisma.couponClaim.findUnique({
      where: { claimReference: claimLookupRef },
      include: {
        campaign: true,
        offer: true,
      },
    });

    // Never reveal another customer's private coupon ownership
    if (!claim || claim.userId !== params.userId) {
      return {
        valid: false,
        statusCode: 'INVALID',
        message: 'This coupon code could not be verified. Please check the code and try again.',
      };
    }

    if (claim.status === 'REDEEMED') {
      return {
        valid: false,
        statusCode: 'REDEEMED',
        message: 'This coupon has already been redeemed.',
      };
    }

    if (claim.status === 'EXPIRED' || claim.status === 'CANCELLED' || (claim.expiresAt && new Date() > claim.expiresAt)) {
      return {
        valid: false,
        statusCode: 'EXPIRED',
        message: 'This coupon is no longer valid.',
      };
    }

    return {
      valid: true,
      statusCode: 'ALREADY_APPLIED',
      sourceKind: 'LUCKY_CLAIM',
      message: 'This coupon is already available in My Rewards.',
      coupon: {
        id: claim.id,
        campaignId: claim.campaignId,
        campaignName: claim.campaign.campaignName,
        maskedReference: claim.claimReference,
        couponType: 'LUCKY_COUPON',
        title: `${claim.offer.badgeText} — ${claim.offer.title}`,
        status: claim.status,
        officeVerificationRequired: claim.campaign.officeVisitRequired,
        eligibleCategories: [claim.offer.category],
        rewardDescription: claim.offer.discountSummary,
        assignedRewardTitle:
          claim.assignedRewardTitle && ['REWARD_ASSIGNED', 'REDEEMED'].includes(claim.status)
            ? claim.assignedRewardTitle
            : null,
        validFrom: claim.campaign.campaignStartAt?.toISOString() ?? null,
        validUntil: (claim.expiresAt ?? claim.campaign.campaignEndAt)?.toISOString() ?? null,
        termsVersion: claim.campaign.termsVersion,
        discountType: 'NONE',
        discountValue: 0,
        maximumDiscountMinor: null,
        minBookingMinor: null,
      },
    };
  }

  // 2) Lookup Admin-Issued CouponCode via keyed HMAC-SHA256 digest
  const digest = hashCouponCode(normalized);
  const codeRecord = await prisma.couponCode.findUnique({
    where: { codeDigest: digest },
    include: { campaign: true },
  });

  if (!codeRecord) {
    return {
      valid: false,
      statusCode: 'INVALID',
      message: 'This coupon code could not be verified. Please check the code and try again.',
    };
  }

  // Ownership restriction (never disclose another customer's identity)
  if (codeRecord.assignedUserId && codeRecord.assignedUserId !== params.userId) {
    return {
      valid: false,
      statusCode: 'NOT_ELIGIBLE',
      message: 'This coupon is not applicable to your account or selected service.',
    };
  }

  const existingApp = await prisma.couponApplication.findUnique({
    where: {
      couponCodeId_userId: {
        couponCodeId: codeRecord.id,
        userId: params.userId,
      },
    },
  });

  const eligibleCategories = safeJsonParse<string[]>(codeRecord.eligibleCategoriesJson, []);

  if (existingApp) {
    if (existingApp.status === 'REDEEMED') {
      return {
        valid: false,
        statusCode: 'REDEEMED',
        message: 'This coupon has already been redeemed.',
      };
    }
    if (existingApp.status === 'EXPIRED' || existingApp.status === 'REVOKED') {
      return {
        valid: false,
        statusCode: 'EXPIRED',
        message: 'This coupon is no longer valid.',
      };
    }
    return {
      valid: true,
      statusCode: 'ALREADY_APPLIED',
      sourceKind: 'COUPON_CODE',
      message: 'This coupon is already available in My Rewards.',
      coupon: {
        id: existingApp.id,
        campaignId: codeRecord.campaignId,
        campaignName: codeRecord.campaign.campaignName,
        maskedReference: codeRecord.codePreview,
        couponType: codeRecord.couponType,
        title: codeRecord.title,
        status: existingApp.status,
        officeVerificationRequired: codeRecord.officeVerificationRequired,
        eligibleCategories,
        rewardDescription: codeRecord.rewardDescription,
        assignedRewardTitle:
          existingApp.assignedRewardTitle && ['REWARD_ASSIGNED', 'REDEEMED'].includes(existingApp.status)
            ? existingApp.assignedRewardTitle
            : null,
        validFrom: (codeRecord.validFrom ?? codeRecord.campaign.campaignStartAt)?.toISOString() ?? null,
        validUntil: (codeRecord.validUntil ?? codeRecord.campaign.campaignEndAt)?.toISOString() ?? null,
        termsVersion: codeRecord.termsVersion,
        discountType: codeRecord.discountType,
        discountValue: codeRecord.discountValue,
        maximumDiscountMinor: codeRecord.maximumDiscountMinor,
        minBookingMinor: codeRecord.minBookingMinor,
      },
    };
  }

  // Campaign approval & activation checks
  if (!codeRecord.isActive || !codeRecord.campaign.adminApproved || codeRecord.campaign.campaignStatus !== 'ACTIVE') {
    return {
      valid: false,
      statusCode: 'CAMPAIGN_UNAVAILABLE',
      message: 'This reward campaign is currently unavailable.',
    };
  }

  const now = new Date();
  const effectiveStart = codeRecord.validFrom ?? codeRecord.campaign.campaignStartAt;
  const effectiveEnd = codeRecord.validUntil ?? codeRecord.campaign.campaignEndAt;

  if (effectiveStart && now < effectiveStart) {
    return {
      valid: false,
      statusCode: 'NOT_YET_ACTIVE',
      message: 'This coupon is not yet active.',
    };
  }
  if (effectiveEnd && now > effectiveEnd) {
    return {
      valid: false,
      statusCode: 'EXPIRED',
      message: 'This coupon is no longer valid.',
    };
  }

  if (codeRecord.usageCount >= codeRecord.usageLimit) {
    return {
      valid: false,
      statusCode: 'REDEEMED',
      message: 'This coupon has already been redeemed or reached its usage limit.',
    };
  }

  if (params.serviceCategory && eligibleCategories.length > 0) {
    const normalizedCat = params.serviceCategory.trim().toLowerCase();
    const matches = eligibleCategories.some((c) => c.trim().toLowerCase() === normalizedCat || c === 'ALL');
    if (!matches) {
      return {
        valid: false,
        statusCode: 'NOT_ELIGIBLE',
        message: 'This coupon is not applicable to your account or selected service.',
      };
    }
  }

  let discountPreview: CouponDiscountComputation | undefined;
  if (typeof params.bookingAmountMinor === 'number') {
    const calc = computeAuthorizedDiscountMinor({
      originalAmountMinor: params.bookingAmountMinor,
      discountType: codeRecord.discountType,
      discountValue: codeRecord.discountValue,
      maximumDiscountMinor: codeRecord.maximumDiscountMinor,
      minBookingMinor: codeRecord.minBookingMinor,
    });
    if (!calc.eligible) {
      return {
        valid: false,
        statusCode: 'NOT_ELIGIBLE',
        message: calc.reason || 'This coupon is not applicable to your account or selected service.',
      };
    }
    discountPreview = calc.computation;
  }

  return {
    valid: true,
    statusCode: 'VALID',
    sourceKind: 'COUPON_CODE',
    message: 'Coupon verified and eligible for your STARVNT account.',
    coupon: {
      id: codeRecord.id,
      campaignId: codeRecord.campaignId,
      campaignName: codeRecord.campaign.campaignName,
      maskedReference: codeRecord.codePreview,
      couponType: codeRecord.couponType,
      title: codeRecord.title,
      status: 'VALID',
      officeVerificationRequired: codeRecord.officeVerificationRequired,
      eligibleCategories,
      rewardDescription: codeRecord.rewardDescription,
      assignedRewardTitle: null,
      validFrom: effectiveStart?.toISOString() ?? null,
      validUntil: effectiveEnd?.toISOString() ?? null,
      termsVersion: codeRecord.termsVersion,
      discountType: codeRecord.discountType,
      discountValue: codeRecord.discountValue,
      maximumDiscountMinor: codeRecord.maximumDiscountMinor,
      minBookingMinor: codeRecord.minBookingMinor,
      discountPreview,
    },
  };
}

/**
 * Concurrency-safe, transactional coupon application.
 * Rechecks all conditions inside a Prisma transaction and atomically increments usageCount.
 * Never marks a coupon as REDEEMED upon application.
 */
export async function applyCouponForUser(params: {
  rawCode: string;
  userId: string;
  actorRole: string;
  serviceCategory?: string;
  bookingId?: string;
  eventId?: string;
  bookingAmountMinor?: number;
}): Promise<{
  ok: boolean;
  httpStatus: number;
  alreadyApplied?: boolean;
  statusCode: CouponValidationStatusCode | 'APPLIED';
  message: string;
  application?: Record<string, unknown>;
}> {
  const precheck = await validateCouponForUser({
    rawCode: params.rawCode,
    userId: params.userId,
    serviceCategory: params.serviceCategory,
    bookingAmountMinor: params.bookingAmountMinor,
  });

  if (precheck.statusCode === 'ALREADY_APPLIED' && precheck.coupon) {
    return {
      ok: true,
      httpStatus: 200,
      alreadyApplied: true,
      statusCode: 'ALREADY_APPLIED',
      message: 'This coupon is already available in My Rewards.',
      application: precheck.coupon as unknown as Record<string, unknown>,
    };
  }

  if (!precheck.valid || precheck.sourceKind !== 'COUPON_CODE') {
    const statusMap: Record<string, number> = {
      INVALID: 400,
      PUBLIC_CAMPAIGN_QR: 400,
      EXPIRED: 409,
      NOT_YET_ACTIVE: 409,
      REDEEMED: 409,
      CAMPAIGN_UNAVAILABLE: 409,
      NOT_ELIGIBLE: 403,
    };
    return {
      ok: false,
      httpStatus: statusMap[precheck.statusCode] || 400,
      statusCode: precheck.statusCode,
      message: precheck.message,
    };
  }

  const digest = hashCouponCode(params.rawCode);

  const txResult = await prisma
    .$transaction(async (tx) => {
      const codeRecord = await tx.couponCode.findUnique({
        where: { codeDigest: digest },
        include: { campaign: true },
      });

      if (!codeRecord || !codeRecord.isActive || !codeRecord.campaign.adminApproved || codeRecord.campaign.campaignStatus !== 'ACTIVE') {
        return {
          ok: false as const,
          httpStatus: 409,
          statusCode: 'CAMPAIGN_UNAVAILABLE' as const,
          message: 'This reward campaign is currently unavailable.',
        };
      }

      const existing = await tx.couponApplication.findUnique({
        where: {
          couponCodeId_userId: { couponCodeId: codeRecord.id, userId: params.userId },
        },
      });
      if (existing) {
        return {
          ok: true as const,
          httpStatus: 200,
          alreadyApplied: true,
          statusCode: 'ALREADY_APPLIED' as const,
          message: 'This coupon is already available in My Rewards.',
          application: {
            id: existing.id,
            campaignId: codeRecord.campaignId,
            campaignName: codeRecord.campaign.campaignName,
            maskedReference: codeRecord.codePreview,
            couponType: codeRecord.couponType,
            title: codeRecord.title,
            status: existing.status,
            officeVerificationRequired: codeRecord.officeVerificationRequired,
            eligibleCategories: safeJsonParse<string[]>(codeRecord.eligibleCategoriesJson, []),
            rewardDescription: codeRecord.rewardDescription,
            appliedDiscountMinor: existing.appliedDiscountMinor,
            appliedAt: existing.appliedAt.toISOString(),
            validUntil: (codeRecord.validUntil ?? codeRecord.campaign.campaignEndAt)?.toISOString() ?? null,
            termsVersion: existing.termsVersion,
          },
        };
      }

      // Atomic conditional increment prevents concurrent over-application beyond usageLimit
      const updatedCode = await tx.couponCode.updateMany({
        where: {
          id: codeRecord.id,
          isActive: true,
          usageCount: { lt: codeRecord.usageLimit },
        },
        data: { usageCount: { increment: 1 } },
      });

      if (updatedCode.count === 0) {
        return {
          ok: false as const,
          httpStatus: 409,
          statusCode: 'REDEEMED' as const,
          message: 'This coupon has already been redeemed or reached its usage limit.',
        };
      }

      let appliedDiscountMinor = 0;
      if (typeof params.bookingAmountMinor === 'number' && params.bookingAmountMinor > 0) {
        const calc = computeAuthorizedDiscountMinor({
          originalAmountMinor: params.bookingAmountMinor,
          discountType: codeRecord.discountType,
          discountValue: codeRecord.discountValue,
          maximumDiscountMinor: codeRecord.maximumDiscountMinor,
          minBookingMinor: codeRecord.minBookingMinor,
        });
        if (calc.eligible) {
          appliedDiscountMinor = calc.computation.discountAmountMinor;
        }
      }

      const nextStatus = codeRecord.officeVerificationRequired ? 'OFFICE_VISIT_PENDING' : 'APPLIED';
      const created = await tx.couponApplication.create({
        data: {
          campaignId: codeRecord.campaignId,
          couponCodeId: codeRecord.id,
          userId: params.userId,
          bookingId: params.bookingId || null,
          eventId: params.eventId || null,
          status: nextStatus,
          appliedDiscountMinor,
          termsVersion: codeRecord.termsVersion,
        },
      });

      await tx.rewardAuditLog.create({
        data: {
          campaignId: codeRecord.campaignId,
          actorUserId: params.userId,
          actorRole: params.actorRole,
          action: 'COUPON_CODE_APPLIED',
          fromStatus: 'VALID',
          toStatus: nextStatus,
          detailsJson: JSON.stringify({
            applicationId: created.id,
            codePreview: codeRecord.codePreview,
            couponType: codeRecord.couponType,
            appliedDiscountMinor,
          }),
        },
      });

      return {
        ok: true as const,
        httpStatus: 201,
        alreadyApplied: false,
        statusCode: 'APPLIED' as const,
        message: 'Coupon successfully applied to your STARVNT account.',
        application: {
          id: created.id,
          campaignId: codeRecord.campaignId,
          campaignName: codeRecord.campaign.campaignName,
          maskedReference: codeRecord.codePreview,
          couponType: codeRecord.couponType,
          title: codeRecord.title,
          status: created.status,
          officeVerificationRequired: codeRecord.officeVerificationRequired,
          eligibleCategories: safeJsonParse<string[]>(codeRecord.eligibleCategoriesJson, []),
          rewardDescription: codeRecord.rewardDescription,
          appliedDiscountMinor: created.appliedDiscountMinor,
          appliedAt: created.appliedAt.toISOString(),
          validUntil: (codeRecord.validUntil ?? codeRecord.campaign.campaignEndAt)?.toISOString() ?? null,
          termsVersion: created.termsVersion,
        },
      };
    })
    .catch(async (err: unknown) => {
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'P2002') {
        const codeRecord = await prisma.couponCode.findUnique({
          where: { codeDigest: digest },
          include: { campaign: true },
        });
        if (codeRecord) {
          const existing = await prisma.couponApplication.findUnique({
            where: { couponCodeId_userId: { couponCodeId: codeRecord.id, userId: params.userId } },
          });
          if (existing) {
            return {
              ok: true as const,
              httpStatus: 200,
              alreadyApplied: true,
              statusCode: 'ALREADY_APPLIED' as const,
              message: 'This coupon is already available in My Rewards.',
              application: {
                id: existing.id,
                campaignId: codeRecord.campaignId,
                campaignName: codeRecord.campaign.campaignName,
                maskedReference: codeRecord.codePreview,
                couponType: codeRecord.couponType,
                title: codeRecord.title,
                status: existing.status,
                officeVerificationRequired: codeRecord.officeVerificationRequired,
                eligibleCategories: safeJsonParse<string[]>(codeRecord.eligibleCategoriesJson, []),
                rewardDescription: codeRecord.rewardDescription,
                appliedDiscountMinor: existing.appliedDiscountMinor,
                appliedAt: existing.appliedAt.toISOString(),
                validUntil: (codeRecord.validUntil ?? codeRecord.campaign.campaignEndAt)?.toISOString() ?? null,
                termsVersion: existing.termsVersion,
              },
            };
          }
        }
      }
      throw err;
    });

  return txResult;
}

/**
 * Generates 1..50 cryptographically random authorized coupon codes (or a single custom code)
 * for Super Admin Coupon Command Center. Stores only keyed HMAC digest + masked preview.
 */
export async function generateAdminCouponCodes(params: {
  campaignId: string;
  adminUserId: string;
  quantity: number;
  customCode?: string;
  prefix?: string;
  couponType: string;
  title: string;
  rewardDescription: string;
  eligibleCategories: string[];
  discountType: string;
  discountValue: number;
  maximumDiscountMinor?: number | null;
  minBookingMinor?: number | null;
  validFrom?: Date | null;
  validUntil?: Date | null;
  usageLimit: number;
  officeVerificationRequired: boolean;
  termsVersion: string;
}): Promise<{ issuedCodes: Array<{ id: string; rawCode: string; codePreview: string }> }> {
  const count = params.customCode ? 1 : Math.min(50, Math.max(1, params.quantity));
  const issuedCodes: Array<{ id: string; rawCode: string; codePreview: string }> = [];

  for (let i = 0; i < count; i += 1) {
    const rawCode = params.customCode
      ? normalizeCouponCodeInput(params.customCode)
      : generateAuthorizedCouponCode(params.prefix || 'SV');
    const codeDigest = hashCouponCode(rawCode);
    const codePreview = maskCouponCode(rawCode);

    const created = await prisma.couponCode.create({
      data: {
        campaignId: params.campaignId,
        codeDigest,
        codePreview,
        couponType: params.couponType,
        title: params.title,
        rewardDescription: params.rewardDescription,
        eligibleCategoriesJson: JSON.stringify(params.eligibleCategories),
        discountType: params.discountType,
        discountValue: params.discountValue,
        maximumDiscountMinor: params.maximumDiscountMinor ?? null,
        minBookingMinor: params.minBookingMinor ?? null,
        validFrom: params.validFrom ?? null,
        validUntil: params.validUntil ?? null,
        usageLimit: params.usageLimit,
        officeVerificationRequired: params.officeVerificationRequired,
        termsVersion: params.termsVersion,
        createdByUserId: params.adminUserId,
      },
    });
    issuedCodes.push({ id: created.id, rawCode, codePreview });
  }

  await prisma.rewardAuditLog.create({
    data: {
      campaignId: params.campaignId,
      actorUserId: params.adminUserId,
      actorRole: 'SUPER_ADMIN',
      action: 'COUPON_CODES_ISSUED',
      detailsJson: JSON.stringify({
        count: issuedCodes.length,
        couponType: params.couponType,
        previews: issuedCodes.map((c) => c.codePreview),
      }),
    },
  });

  return { issuedCodes };
}
