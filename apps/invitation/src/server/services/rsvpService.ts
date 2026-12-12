import { prisma } from '../db.ts';
import {
  generateGuestPassReference,
  hashCouponCode,
  signGuestPassQrPayload,
} from '../rewardsCrypto.ts';
import { safeJsonParse } from '../validationService.ts';

export const ALLOWED_FOOD_PREFERENCES = new Set([
  'UNSPECIFIED',
  'VEG',
  'NON_VEG',
  'VEGAN',
  'JAIN',
  'EGG_FREE',
  'HALAL',
  'OTHER',
]);

export const ALLOWED_RSVP_STATUSES = new Set(['PENDING', 'ATTENDING', 'DECLINED', 'MAYBE']);

export interface RsvpMemberInput {
  id?: string;
  displayName: string;
  attendanceStatus?: string;
  foodPreference?: string;
  allergies?: string[];
  dietaryNotes?: string;
  accessibilityNeeds?: string;
  isChild?: boolean;
  accommodationRequired?: boolean;
  transportRequired?: boolean;
}

export interface SubmitGuestRsvpInput {
  guestGroupId: string;
  rsvpStatus: string;
  confirmedPartySize?: number;
  tentativePartySize?: number;
  rsvpMessage?: string;
  functionCounts?: Record<string, number>;
  members?: RsvpMemberInput[];
  actorType: 'GUEST' | 'HOST';
  note?: string;
}

export interface CateringEstimateInput {
  confirmedGuests: number;
  staffMealCount: number;
  vendorMealCount: number;
  bufferPercentage: number;
  perPlateCostMinor: number;
  vegPlateCostMinor?: number | null;
  nonVegPlateCostMinor?: number | null;
  vegRatio?: number; // 0..1 when split pricing is active
}

export interface CateringEstimateResult {
  baseTotalPlates: number;
  recommendedPlates: number;
  bufferPlates: number;
  estimatedCostMinor: number;
  vegPlates: number;
  nonVegPlates: number;
  scenarios: Array<{
    bufferPercentage: number;
    recommendedPlates: number;
    estimatedCostMinor: number;
  }>;
}

/**
 * Pure integer-safe catering headcount & minor-unit cost calculator.
 * Always rounds recommended plates UP with Math.ceil so hosts never under-order.
 */
export function calculateCateringEstimate(input: CateringEstimateInput): CateringEstimateResult {
  const confirmed = Math.max(0, Math.floor(Number(input.confirmedGuests) || 0));
  const staff = Math.max(0, Math.floor(Number(input.staffMealCount) || 0));
  const vendor = Math.max(0, Math.floor(Number(input.vendorMealCount) || 0));
  const bufferPct = Math.max(0, Math.min(100, Number(input.bufferPercentage) || 0));
  const baseTotalPlates = confirmed + staff + vendor;
  const recommendedPlates = Math.ceil(baseTotalPlates * (1 + bufferPct / 100));
  const bufferPlates = Math.max(0, recommendedPlates - baseTotalPlates);

  const hasSplitPricing =
    input.vegPlateCostMinor != null &&
    input.nonVegPlateCostMinor != null &&
    input.vegPlateCostMinor >= 0 &&
    input.nonVegPlateCostMinor >= 0;

  const vegRatio =
    typeof input.vegRatio === 'number' && Number.isFinite(input.vegRatio)
      ? Math.max(0, Math.min(1, input.vegRatio))
      : 0.5;

  const computeCostForPlates = (plates: number) => {
    if (hasSplitPricing) {
      const vegP = Math.round(plates * vegRatio);
      const nonVegP = Math.max(0, plates - vegP);
      return {
        vegPlates: vegP,
        nonVegPlates: nonVegP,
        costMinor:
          vegP * Math.max(0, Math.round(input.vegPlateCostMinor!)) +
          nonVegP * Math.max(0, Math.round(input.nonVegPlateCostMinor!)),
      };
    }
    return {
      vegPlates: 0,
      nonVegPlates: 0,
      costMinor: plates * Math.max(0, Math.round(input.perPlateCostMinor || 0)),
    };
  };

  const primary = computeCostForPlates(recommendedPlates);
  const scenarios = [0, 5, 10, 15].map((pct) => {
    const plates = Math.ceil(baseTotalPlates * (1 + pct / 100));
    const calc = computeCostForPlates(plates);
    return {
      bufferPercentage: pct,
      recommendedPlates: plates,
      estimatedCostMinor: calc.costMinor,
    };
  });

  return {
    baseTotalPlates,
    recommendedPlates,
    bufferPlates,
    estimatedCostMinor: primary.costMinor,
    vegPlates: primary.vegPlates,
    nonVegPlates: primary.nonVegPlates,
    scenarios,
  };
}

function validateNonNegativeInt(val: unknown, fieldName: string): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || !Number.isInteger(val) || val < 0) {
    throw Object.assign(new Error(`${fieldName} must be a non-negative whole number.`), {
      statusCode: 400,
      code: 'INVALID_COUNT',
    });
  }
  return val;
}

/**
 * Authoritative transactional RSVP submission & update engine.
 * Enforces maxAllowedGuests, function eligibility, RSVP deadlines, integer counts,
 * zero double-counting on updates, revision history, and GuestPass synchronization.
 */
export async function submitGuestRsvp(input: SubmitGuestRsvpInput) {
  const status = String(input.rsvpStatus || '').trim().toUpperCase();
  if (!ALLOWED_RSVP_STATUSES.has(status)) {
    throw Object.assign(new Error('Invalid RSVP status. Must be ATTENDING, DECLINED, MAYBE, or PENDING.'), {
      statusCode: 400,
      code: 'INVALID_RSVP_STATUS',
    });
  }

  const group = await prisma.guestGroup.findFirst({
    where: { id: input.guestGroupId, archivedAt: null },
    include: {
      event: {
        include: {
          scheduleItems: { orderBy: { sortOrder: 'asc' } },
        },
      },
      members: true,
      functionAttendances: true,
      checkInPasses: { where: { status: { not: 'REVOKED' } }, orderBy: { issuedAt: 'desc' } },
    },
  });

  if (!group) {
    throw Object.assign(new Error('Guest invitation record not found.'), {
      statusCode: 404,
      code: 'GUEST_NOT_FOUND',
    });
  }

  const maxAllowed = Math.max(1, group.maxAllowedGuests);
  let confirmedPartySize = 0;
  let tentativePartySize = 0;

  if (status === 'ATTENDING') {
    const rawConfirmed =
      input.confirmedPartySize !== undefined ? input.confirmedPartySize : Math.min(1, maxAllowed);
    confirmedPartySize = validateNonNegativeInt(rawConfirmed, 'Confirmed guest count');
    if (confirmedPartySize < 1) {
      throw Object.assign(new Error('Confirmed guest count must be at least 1 when attending.'), {
        statusCode: 400,
        code: 'MIN_ATTENDING_ONE',
      });
    }
    if (confirmedPartySize > maxAllowed) {
      throw Object.assign(
        new Error(
          `Your invitation allows up to ${maxAllowed} guest(s). Requested ${confirmedPartySize} exceeds the host limit.`,
        ),
        {
          statusCode: 400,
          code: 'MAX_ALLOWED_EXCEEDED',
        },
      );
    }
    tentativePartySize = 0;
  } else if (status === 'DECLINED') {
    confirmedPartySize = 0;
    tentativePartySize = 0;
  } else if (status === 'MAYBE') {
    confirmedPartySize = 0;
    const rawTentative =
      input.tentativePartySize !== undefined
        ? input.tentativePartySize
        : input.confirmedPartySize !== undefined
          ? input.confirmedPartySize
          : 0;
    tentativePartySize = validateNonNegativeInt(rawTentative, 'Tentative guest count');
    if (tentativePartySize > maxAllowed) {
      throw Object.assign(
        new Error(`Tentative guest count (${tentativePartySize}) cannot exceed max allowed (${maxAllowed}).`),
        {
          statusCode: 400,
          code: 'MAX_ALLOWED_EXCEEDED',
        },
      );
    }
  } else {
    // PENDING
    confirmedPartySize = 0;
    tentativePartySize = 0;
  }

  // Validate function eligibility & per-function counts
  const invitedIds = safeJsonParse<string[]>(group.invitedFunctionIdsJson, []);
  const eventFunctions = group.event.scheduleItems;
  const eligibleFunctions =
    invitedIds.length > 0
      ? eventFunctions.filter((fn) => invitedIds.includes(fn.id))
      : eventFunctions.filter((fn) => fn.rsvpEnabled);
  const eligibleIdSet = new Set(eligibleFunctions.map((fn) => fn.id));

  const now = new Date();
  const normalizedFunctionCounts: Record<string, { confirmedCount: number; tentativeCount: number }> = {};

  if (input.functionCounts && Object.keys(input.functionCounts).length > 0) {
    for (const [fnId, rawCount] of Object.entries(input.functionCounts)) {
      if (!eligibleIdSet.has(fnId)) {
        throw Object.assign(new Error('You are not invited to one of the selected functions.'), {
          statusCode: 403,
          code: 'FUNCTION_NOT_INVITED',
        });
      }
      const fnObj = eligibleFunctions.find((f) => f.id === fnId);
      if (input.actorType === 'GUEST' && fnObj?.rsvpDeadlineUtc && now > fnObj.rsvpDeadlineUtc) {
        throw Object.assign(
          new Error(`RSVP deadline for ${fnObj.titleEn} has already passed. Please contact the host.`),
          {
            statusCode: 400,
            code: 'RSVP_DEADLINE_PASSED',
          },
        );
      }

      const count = validateNonNegativeInt(rawCount, `Function guest count for ${fnObj?.titleEn || fnId}`);
      if (status === 'ATTENDING') {
        if (count > confirmedPartySize) {
          throw Object.assign(
            new Error(
              `Attendance for ${fnObj?.titleEn || 'function'} (${count}) cannot exceed your confirmed party size (${confirmedPartySize}).`,
            ),
            {
              statusCode: 400,
              code: 'FUNCTION_COUNT_EXCEEDS_PARTY',
            },
          );
        }
        normalizedFunctionCounts[fnId] = { confirmedCount: count, tentativeCount: 0 };
      } else if (status === 'MAYBE') {
        if (count > tentativePartySize) {
          throw Object.assign(
            new Error(
              `Tentative count for ${fnObj?.titleEn || 'function'} (${count}) cannot exceed tentative party size (${tentativePartySize}).`,
            ),
            {
              statusCode: 400,
              code: 'FUNCTION_COUNT_EXCEEDS_PARTY',
            },
          );
        }
        normalizedFunctionCounts[fnId] = { confirmedCount: 0, tentativeCount: count };
      } else {
        normalizedFunctionCounts[fnId] = { confirmedCount: 0, tentativeCount: 0 };
      }
    }
  } else if (eligibleFunctions.length > 0) {
    // Default per-function counts cleanly from party size when guest submits simple RSVP
    for (const fn of eligibleFunctions) {
      normalizedFunctionCounts[fn.id] = {
        confirmedCount: status === 'ATTENDING' ? confirmedPartySize : 0,
        tentativeCount: status === 'MAYBE' ? tentativePartySize : 0,
      };
    }
  }

  // Sanitize optional member list
  const sanitizedMembers =
    Array.isArray(input.members) && input.members.length > 0
      ? input.members.slice(0, maxAllowed).map((m, idx) => {
          const food = String(m.foodPreference || 'UNSPECIFIED').toUpperCase();
          const allergies = Array.isArray(m.allergies)
            ? m.allergies
                .map((a) => String(a).trim().toUpperCase().slice(0, 48))
                .filter(Boolean)
                .slice(0, 10)
            : [];
          return {
            displayName: String(m.displayName || `${group.displayName} Guest ${idx + 1}`).trim().slice(0, 120),
            attendanceStatus:
              status === 'DECLINED'
                ? 'DECLINED'
                : status === 'MAYBE'
                  ? 'MAYBE'
                  : m.attendanceStatus && ALLOWED_RSVP_STATUSES.has(m.attendanceStatus.toUpperCase())
                    ? m.attendanceStatus.toUpperCase()
                    : status,
            foodPreference: ALLOWED_FOOD_PREFERENCES.has(food) ? food : 'UNSPECIFIED',
            allergiesJson: JSON.stringify(allergies),
            dietaryNotes: String(m.dietaryNotes || '').trim().slice(0, 240),
            accessibilityNeeds: String(m.accessibilityNeeds || '').trim().slice(0, 240),
            isChild: Boolean(m.isChild),
            accommodationRequired: Boolean(m.accommodationRequired),
            transportRequired: Boolean(m.transportRequired),
          };
        })
      : null;

  const updated = await prisma.$transaction(async (tx) => {
    const nextGroup = await tx.guestGroup.update({
      where: { id: group.id },
      data: {
        rsvpStatus: status,
        confirmedPartySize,
        tentativePartySize,
        rsvpMessage:
          input.rsvpMessage !== undefined ? String(input.rsvpMessage).trim().slice(0, 500) : group.rsvpMessage,
        rsvpUpdatedAt: new Date(),
        capacityConflictFlag: confirmedPartySize > maxAllowed,
        invitationStatus:
          group.invitationStatus === 'NOT_SENT' || group.invitationStatus === 'LINK_GENERATED'
            ? 'OPENED'
            : group.invitationStatus,
      },
    });

    // Upsert FunctionAttendance for every eligible function (zero double-counting!)
    for (const fn of eligibleFunctions) {
      const counts = normalizedFunctionCounts[fn.id] || { confirmedCount: 0, tentativeCount: 0 };
      await tx.functionAttendance.upsert({
        where: {
          guestGroupId_scheduleItemId: {
            guestGroupId: group.id,
            scheduleItemId: fn.id,
          },
        },
        create: {
          eventId: group.eventId,
          guestGroupId: group.id,
          scheduleItemId: fn.id,
          confirmedCount: counts.confirmedCount,
          tentativeCount: counts.tentativeCount,
        },
        update: {
          confirmedCount: counts.confirmedCount,
          tentativeCount: counts.tentativeCount,
        },
      });
    }

    // Update members if explicitly provided
    if (sanitizedMembers) {
      await tx.guestMember.deleteMany({ where: { guestGroupId: group.id } });
      if (sanitizedMembers.length > 0) {
        await tx.guestMember.createMany({
          data: sanitizedMembers.map((m) => ({
            guestGroupId: group.id,
            ...m,
          })),
        });
      }
    }

    // Write immutable RSVP Revision Audit record
    await tx.guestRsvpRevision.create({
      data: {
        eventId: group.eventId,
        guestGroupId: group.id,
        previousStatus: group.rsvpStatus,
        nextStatus: status,
        confirmedPartySize,
        tentativePartySize,
        functionCountsJson: JSON.stringify(normalizedFunctionCounts),
        actorType: input.actorType,
        note: String(input.note || '').trim().slice(0, 240),
      },
    });

    // Synchronize signed Digital GuestPass (zero PII in QR payload)
    let activePass = group.checkInPasses[0] || null;
    if (status === 'ATTENDING' && confirmedPartySize > 0) {
      if (activePass) {
        activePass = await tx.guestCheckInPass.update({
          where: { id: activePass.id },
          data: {
            allowedCount: confirmedPartySize,
            status:
              activePass.checkedInCount >= confirmedPartySize
                ? 'COMPLETED'
                : activePass.checkedInCount > 0
                  ? 'PARTIAL'
                  : 'ACTIVE',
          },
        });
      } else {
        const passRef = generateGuestPassReference();
        const { qrPayloadSigned, tokenHash } = signGuestPassQrPayload({
          eventId: group.eventId,
          passReference: passRef,
        });
        activePass = await tx.guestCheckInPass.create({
          data: {
            eventId: group.eventId,
            guestGroupId: group.id,
            passReference: passRef,
            tokenHash,
            qrPayloadSigned,
            passType: group.vipTier !== 'NONE' ? 'VIP' : confirmedPartySize > 1 ? 'GROUP' : 'INDIVIDUAL',
            allowedCount: confirmedPartySize,
            checkedInCount: 0,
            status: 'ACTIVE',
          },
        });
      }
    } else if (status === 'DECLINED' && activePass && activePass.checkedInCount === 0) {
      activePass = await tx.guestCheckInPass.update({
        where: { id: activePass.id },
        data: { status: 'REVOKED', revokedAt: new Date() },
      });
    }

    return { group: nextGroup, activePass };
  });

  const refreshed = await prisma.guestGroup.findUnique({
    where: { id: updated.group.id },
    include: {
      members: true,
      functionAttendances: { include: { scheduleItem: true } },
      checkInPasses: { where: { status: { not: 'REVOKED' } }, orderBy: { issuedAt: 'desc' }, take: 1 },
      rsvpRevisions: { orderBy: { createdAt: 'desc' }, take: 10 },
    },
  });

  return refreshed;
}

/**
 * Computes authoritative RSVP, headcount, function-wise attendance, food preference,
 * and allergy analytics for an event (never conflating unique guests with function instances).
 */
export async function computeEventRsvpSummary(eventId: string) {
  const [groups, functions, checkInPasses] = await Promise.all([
    prisma.guestGroup.findMany({
      where: { eventId, archivedAt: null },
      include: {
        members: true,
        functionAttendances: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.eventScheduleItem.findMany({
      where: { eventId },
      orderBy: { sortOrder: 'asc' },
    }),
    prisma.guestCheckInPass.findMany({
      where: { eventId, status: { not: 'REVOKED' } },
    }),
  ]);

  let totalInvitedCapacity = 0;
  let attendingParties = 0;
  let declinedParties = 0;
  let maybeParties = 0;
  let pendingParties = 0;
  let uniqueConfirmedGuests = 0;
  let uniqueTentativeGuests = 0;
  let accommodationRequiredGuests = 0;
  let transportRequiredGuests = 0;
  let vipParties = 0;
  let vipConfirmedGuests = 0;

  const categoryBreakdown: Record<string, { parties: number; confirmedGuests: number; pendingParties: number }> = {};

  // Food preference primary buckets + overlapping allergy flags
  const primaryFoodCounts: Record<string, number> = {
    VEG: 0,
    NON_VEG: 0,
    VEGAN: 0,
    JAIN: 0,
    EGG_FREE: 0,
    HALAL: 0,
    OTHER: 0,
    UNSPECIFIED: 0,
  };
  const allergyCounts: Record<string, number> = {};
  let childConfirmedCount = 0;

  for (const g of groups) {
    totalInvitedCapacity += Math.max(0, g.maxAllowedGuests);
    const cat = g.guestCategory || 'FAMILY';
    if (!categoryBreakdown[cat]) {
      categoryBreakdown[cat] = { parties: 0, confirmedGuests: 0, pendingParties: 0 };
    }
    categoryBreakdown[cat].parties += 1;

    if (g.vipTier && g.vipTier !== 'NONE') {
      vipParties += 1;
    }

    if (g.rsvpStatus === 'ATTENDING') {
      attendingParties += 1;
      uniqueConfirmedGuests += g.confirmedPartySize;
      categoryBreakdown[cat].confirmedGuests += g.confirmedPartySize;
      if (g.vipTier && g.vipTier !== 'NONE') {
        vipConfirmedGuests += g.confirmedPartySize;
      }

      // Compute primary food counts cleanly so sum(primaryFoodCounts) === uniqueConfirmedGuests
      const attendingMembers = g.members.filter((m) => m.attendanceStatus === 'ATTENDING');
      const accountedMembers = attendingMembers.slice(0, g.confirmedPartySize);
      for (const m of accountedMembers) {
        const pref = ALLOWED_FOOD_PREFERENCES.has(m.foodPreference) ? m.foodPreference : 'UNSPECIFIED';
        primaryFoodCounts[pref] = (primaryFoodCounts[pref] || 0) + 1;
        if (m.isChild) childConfirmedCount += 1;
        if (m.accommodationRequired) accommodationRequiredGuests += 1;
        if (m.transportRequired) transportRequiredGuests += 1;

        const allergies = safeJsonParse<string[]>(m.allergiesJson, []);
        for (const a of allergies) {
          const key = String(a).trim().toUpperCase();
          if (key) allergyCounts[key] = (allergyCounts[key] || 0) + 1;
        }
      }
      const unaccounted = Math.max(0, g.confirmedPartySize - accountedMembers.length);
      if (unaccounted > 0) {
        primaryFoodCounts.UNSPECIFIED += unaccounted;
      }
    } else if (g.rsvpStatus === 'DECLINED') {
      declinedParties += 1;
    } else if (g.rsvpStatus === 'MAYBE') {
      maybeParties += 1;
      uniqueTentativeGuests += g.tentativePartySize;
    } else {
      pendingParties += 1;
      categoryBreakdown[cat].pendingParties += 1;
    }
  }

  const totalInvitedParties = groups.length;
  const respondedParties = attendingParties + declinedParties + maybeParties;
  const responseRatePct =
    totalInvitedParties > 0 ? Number(((respondedParties / totalInvitedParties) * 100).toFixed(1)) : 0;
  const confirmationRatePct =
    totalInvitedParties > 0 ? Number(((attendingParties / totalInvitedParties) * 100).toFixed(1)) : 0;

  // Function-wise attendance (strictly separate from uniqueConfirmedGuests!)
  let totalFunctionAttendanceInstances = 0;
  const functionHeadcounts = functions.map((fn) => {
    let confirmedHeadcount = 0;
    let tentativeHeadcount = 0;
    let checkedInCount = 0;
    let attendingGroups = 0;

    for (const g of groups) {
      const fa = g.functionAttendances.find((a) => a.scheduleItemId === fn.id);
      if (fa) {
        confirmedHeadcount += fa.confirmedCount;
        tentativeHeadcount += fa.tentativeCount;
        checkedInCount += fa.checkedInCount;
        if (fa.confirmedCount > 0) attendingGroups += 1;
      }
    }
    totalFunctionAttendanceInstances += confirmedHeadcount;
    const overCapacity = fn.capacity != null && fn.capacity > 0 && confirmedHeadcount > fn.capacity;

    return {
      scheduleItemId: fn.id,
      title: fn.titleEn,
      startsAt: fn.startUtc ? fn.startUtc.toISOString() : '',
      venueName: fn.venueName,
      capacity: fn.capacity,
      rsvpEnabled: fn.rsvpEnabled,
      mealRequired: fn.mealRequired,
      seatingRequired: fn.seatingRequired,
      checkInEnabled: fn.checkInEnabled,
      confirmedHeadcount,
      tentativeHeadcount,
      checkedInCount,
      attendingGroups,
      overCapacity,
    };
  });

  const totalCheckedInGuests = checkInPasses.reduce((sum, p) => sum + p.checkedInCount, 0);
  const totalPassCapacity = checkInPasses.reduce((sum, p) => sum + p.allowedCount, 0);

  return {
    totalInvitedParties,
    totalInvitedCapacity,
    respondedParties,
    attendingParties,
    declinedParties,
    maybeParties,
    pendingParties,
    uniqueConfirmedGuests,
    uniqueTentativeGuests,
    totalFunctionAttendanceInstances,
    responseRatePct,
    confirmationRatePct,
    vipParties,
    vipConfirmedGuests,
    childConfirmedCount,
    accommodationRequiredGuests,
    transportRequiredGuests,
    totalCheckedInGuests,
    totalPassCapacity,
    checkInRatePct:
      uniqueConfirmedGuests > 0 ? Number(((totalCheckedInGuests / uniqueConfirmedGuests) * 100).toFixed(1)) : 0,
    primaryFoodCounts,
    allergyCounts,
    categoryBreakdown,
    functionHeadcounts,
  };
}

/**
 * Computes live Catering Intelligence for every MealSession in an event.
 */
export async function computeCateringIntelligence(eventId: string) {
  const [summary, sessions] = await Promise.all([
    computeEventRsvpSummary(eventId),
    prisma.mealSession.findMany({
      where: { eventId },
      include: { scheduleItem: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const specifiedVegLike =
    (summary.primaryFoodCounts.VEG || 0) +
    (summary.primaryFoodCounts.VEGAN || 0) +
    (summary.primaryFoodCounts.JAIN || 0) +
    (summary.primaryFoodCounts.EGG_FREE || 0);
  const specifiedNonVeg =
    (summary.primaryFoodCounts.NON_VEG || 0) + (summary.primaryFoodCounts.HALAL || 0);
  const specifiedTotal = specifiedVegLike + specifiedNonVeg;
  const vegRatio = specifiedTotal > 0 ? specifiedVegLike / specifiedTotal : 0.5;

  const computedSessions = sessions.map((session) => {
    const linkedFn = session.scheduleItemId
      ? summary.functionHeadcounts.find((f) => f.scheduleItemId === session.scheduleItemId)
      : null;
    const confirmedGuests = linkedFn ? linkedFn.confirmedHeadcount : summary.uniqueConfirmedGuests;

    const estimate = calculateCateringEstimate({
      confirmedGuests,
      staffMealCount: session.staffMealCount,
      vendorMealCount: session.vendorMealCount,
      bufferPercentage: session.bufferPercentage,
      perPlateCostMinor: session.perPlateCostMinor,
      vegPlateCostMinor: session.vegPlateCostMinor,
      nonVegPlateCostMinor: session.nonVegPlateCostMinor,
      vegRatio,
    });

    return {
      ...session,
      menuItems: safeJsonParse<string[]>(session.menuItemsJson, []),
      confirmedGuests,
      ...estimate,
    };
  });

  const totalRecommendedPlates = computedSessions.reduce((s, m) => s + m.recommendedPlates, 0);
  const totalEstimatedCostMinor = computedSessions.reduce((s, m) => s + m.estimatedCostMinor, 0);

  return {
    sessions: computedSessions,
    totalRecommendedPlates,
    totalEstimatedCostMinor,
    vegRatio: Number((vegRatio * 100).toFixed(1)),
    foodCounts: summary.primaryFoodCounts,
    allergyCounts: summary.allergyCounts,
  };
}
