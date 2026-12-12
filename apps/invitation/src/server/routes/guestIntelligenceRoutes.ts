import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.ts';
import { requireAuth, type AuthenticatedRequest } from '../authMiddleware.ts';
import { generateCouponQrSvg, generateGuestInviteToken } from '../rewardsCrypto.ts';
import { buildSafeCsvWithBom, parseCsvText, sanitizeDownloadFilename } from '../utils/csvSanitizer.ts';
import { safeJsonParse } from '../validationService.ts';
import {
  computeCateringIntelligence,
  computeEventRsvpSummary,
  submitGuestRsvp,
} from '../services/rsvpService.ts';
import {
  applySeatingProposal,
  assignGuestSeat,
  buildLocalizedReminderCopy,
  computeEventBudgetSummary,
  createRoomAllocationSafe,
  createTransportTripSafe,
  ensureGuestPassForGroup,
  generateDeterministicSeatingProposal,
  linkCateringSessionToBudget,
  processGuestPassCheckIn,
  runGroundedAuraEventCopilot,
} from '../services/guestOpsService.ts';

export const guestIntelligenceRouter = Router();
guestIntelligenceRouter.use(requireAuth);

export const publicGuestRsvpRouter = Router();

const publicRsvpLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    data: null,
    error: { code: 'RATE_LIMITED', message: 'Too many RSVP requests. Please try again in a moment.' },
  },
});

async function requireEventAccess(req: AuthenticatedRequest, res: Response, eventId: string) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, archivedAt: null },
    select: {
      id: true,
      ownerId: true,
      slug: true,
      titleEn: true,
      subtitleEn: true,
      categoryKey: true,
      themeKey: true,
      defaultLocale: true,
      startUtc: true,
      venueName: true,
      venueAddress: true,
    },
  });

  if (!event) {
    res.status(404).json({
      ok: false,
      data: null,
      error: { code: 'EVENT_NOT_FOUND', message: 'Event not found.' },
    });
    return null;
  }

  if (req.user!.role !== 'SUPER_ADMIN' && event.ownerId !== req.user!.sub) {
    res.status(403).json({
      ok: false,
      data: null,
      error: { code: 'FORBIDDEN', message: 'You do not have access to this event workspace.' },
    });
    return null;
  }

  return {
    id: event.id,
    ownerId: event.ownerId,
    slug: event.slug,
    title: event.titleEn || 'Untitled Event',
    subtitle: event.subtitleEn || '',
    categoryKey: event.categoryKey,
    themeKey: event.themeKey,
    defaultLocale: event.defaultLocale,
    eventStartUtc: event.startUtc ? event.startUtc.toISOString() : '',
    venueName: event.venueName || '',
    city: event.venueAddress || '',
  };
}

function sendServiceError(res: Response, err: unknown) {
  const e = err as { statusCode?: number; code?: string; message?: string };
  if (e?.statusCode && e.statusCode >= 400 && e.statusCode < 500) {
    res.status(e.statusCode).json({
      ok: false,
      data: null,
      error: { code: e.code || 'BAD_REQUEST', message: e.message || 'Request failed.' },
    });
    return true;
  }
  return false;
}

// ============================================================================
// 1. OVERVIEW & LIVE OPERATIONAL COMMAND CENTER
// ============================================================================
guestIntelligenceRouter.get('/:eventId/guest-intelligence', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const [rsvpSummary, catering, budget, tables, rooms, trips, vipTasks] = await Promise.all([
      computeEventRsvpSummary(event.id),
      computeCateringIntelligence(event.id),
      computeEventBudgetSummary(event.id),
      prisma.seatingTable.findMany({ where: { eventId: event.id }, include: { assignments: true } }),
      prisma.accommodationRoom.findMany({
        where: { property: { eventId: event.id } },
        include: { allocations: { where: { status: { notIn: ['CANCELLED', 'CHECKED_OUT'] } } } },
      }),
      prisma.transportRequest.findMany({ where: { eventId: event.id, status: { not: 'CANCELLED' } } }),
      prisma.hospitalityTask.findMany({
        where: { eventId: event.id },
        include: { guestGroup: { select: { id: true, displayName: true, vipTier: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const totalSeatsCapacity = tables.reduce((s, t) => s + t.capacity, 0);
    const totalSeatsAssigned = tables.reduce((s, t) => s + t.assignments.length, 0);
    const unseatedConfirmed = Math.max(0, rsvpSummary.uniqueConfirmedGuests - totalSeatsAssigned);

    const alerts: Array<{ severity: 'HIGH' | 'MEDIUM' | 'INFO'; module: string; message: string }> = [];
    for (const fn of rsvpSummary.functionHeadcounts) {
      if (fn.overCapacity) {
        alerts.push({
          severity: 'HIGH',
          module: 'FUNCTIONS',
          message: `${fn.title} confirmed headcount (${fn.confirmedHeadcount}) exceeds venue capacity (${fn.capacity}).`,
        });
      }
    }
    if (unseatedConfirmed > 0 && tables.length > 0) {
      alerts.push({
        severity: 'MEDIUM',
        module: 'SEATING',
        message: `${unseatedConfirmed} confirmed guest(s) are not yet assigned to a table.`,
      });
    }
    const unassignedTrips = trips.filter((t) => !t.vehicleId || !t.driverId).length;
    if (unassignedTrips > 0) {
      alerts.push({
        severity: 'MEDIUM',
        module: 'TRANSPORT',
        message: `${unassignedTrips} transport trip(s) still need vehicle or driver assignment.`,
      });
    }
    const openVip = vipTasks.filter((t) => t.status !== 'COMPLETED' && t.status !== 'CANCELLED').length;
    if (openVip > 0) {
      alerts.push({
        severity: 'INFO',
        module: 'HOSPITALITY',
        message: `${openVip} VIP hospitality task(s) are currently open.`,
      });
    }

    res.json({
      ok: true,
      data: {
        event,
        rsvpSummary,
        catering: {
          sessionCount: catering.sessions.length,
          totalRecommendedPlates: catering.totalRecommendedPlates,
          totalEstimatedCostMinor: catering.totalEstimatedCostMinor,
        },
        seating: {
          tableCount: tables.length,
          totalSeatsCapacity,
          totalSeatsAssigned,
          unseatedConfirmed,
        },
        accommodation: {
          roomCount: rooms.length,
          totalRoomCapacity: rooms.reduce((s, r) => s + r.capacity, 0),
          allocatedOccupants: rooms.reduce(
            (s, r) => s + r.allocations.reduce((acc, a) => acc + a.occupantCount, 0),
            0,
          ),
        },
        transport: {
          totalTrips: trips.length,
          unassignedTrips,
        },
        hospitality: {
          totalTasks: vipTasks.length,
          openTasks: openVip,
        },
        budget: {
          totalEstimatedMinor: budget.totalEstimatedMinor,
          totalPaidMinor: budget.totalPaidMinor,
          totalOutstandingMinor: budget.totalOutstandingMinor,
        },
        alerts,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. MULTI-FUNCTION EVENT MANAGEMENT
// ============================================================================
guestIntelligenceRouter.get('/:eventId/functions', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const [items, summary] = await Promise.all([
      prisma.eventScheduleItem.findMany({ where: { eventId: event.id }, orderBy: { sortOrder: 'asc' } }),
      computeEventRsvpSummary(event.id),
    ]);

    const headcountMap = new Map(summary.functionHeadcounts.map((f) => [f.scheduleItemId, f]));
    res.json({
      ok: true,
      data: {
        functions: items.map((fn) => ({
          ...fn,
          title: fn.titleEn,
          startsAt: fn.startUtc ? fn.startUtc.toISOString() : '',
          endsAt: fn.endUtc ? fn.endUtc.toISOString() : null,
          dressCode: fn.dressCodeEn,
          notes: fn.descriptionEn,
          ...(headcountMap.get(fn.id) || {
            confirmedHeadcount: 0,
            tentativeHeadcount: 0,
            checkedInCount: 0,
            attendingGroups: 0,
            overCapacity: false,
          }),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/functions', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      title: z.string().trim().min(2).max(120),
      startsAt: z.string(),
      endsAt: z.string().nullable().optional(),
      venueName: z.string().trim().max(160).optional().default(''),
      venueAddress: z.string().trim().max(240).optional().default(''),
      dressCode: z.string().trim().max(120).optional().default(''),
      notes: z.string().trim().max(400).optional().default(''),
      capacity: z.number().int().min(1).max(100000).nullable().optional(),
      rsvpEnabled: z.boolean().optional().default(true),
      rsvpDeadlineUtc: z.string().nullable().optional(),
      mealRequired: z.boolean().optional().default(true),
      seatingRequired: z.boolean().optional().default(false),
      transportRequired: z.boolean().optional().default(false),
      checkInEnabled: z.boolean().optional().default(true),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid function details.' },
      });
    }

    const startsAt = new Date(parsed.data.startsAt);
    if (Number.isNaN(startsAt.getTime())) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'INVALID_DATE', message: 'Invalid function start date/time.' },
      });
    }

    const count = await prisma.eventScheduleItem.count({ where: { eventId: event.id } });
    const created = await prisma.eventScheduleItem.create({
      data: {
        eventId: event.id,
        titleEn: parsed.data.title,
        startUtc: startsAt,
        endUtc: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
        venueName: parsed.data.venueName,
        venueAddress: parsed.data.venueAddress,
        dressCodeEn: parsed.data.dressCode,
        descriptionEn: parsed.data.notes,
        capacity: parsed.data.capacity ?? null,
        rsvpEnabled: parsed.data.rsvpEnabled,
        rsvpDeadlineUtc: parsed.data.rsvpDeadlineUtc ? new Date(parsed.data.rsvpDeadlineUtc) : null,
        mealRequired: parsed.data.mealRequired,
        seatingRequired: parsed.data.seatingRequired,
        transportRequired: parsed.data.transportRequired,
        checkInEnabled: parsed.data.checkInEnabled,
        sortOrder: count,
      },
    });

    res.status(201).json({
      ok: true,
      data: {
        fn: {
          ...created,
          title: created.titleEn,
          startsAt: created.startUtc ? created.startUtc.toISOString() : '',
          endsAt: created.endUtc ? created.endUtc.toISOString() : null,
          dressCode: created.dressCodeEn,
          notes: created.descriptionEn,
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.delete('/:eventId/functions/:fnId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.eventScheduleItem.findFirst({
      where: { id: String(req.params.fnId || ''), eventId: event.id },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Event function not found.' },
      });
    }

    await prisma.eventScheduleItem.delete({ where: { id: existing.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. MASTER GUEST LIST, PERSONALIZED LINKS & CSV IMPORT
// ============================================================================
guestIntelligenceRouter.get('/:eventId/guests', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const statusFilter = String(req.query.status || '').toUpperCase();
    const categoryFilter = String(req.query.category || '').toUpperCase();
    const search = String(req.query.q || '').trim().toLowerCase();

    const groups = await prisma.guestGroup.findMany({
      where: {
        eventId: event.id,
        archivedAt: null,
        ...(statusFilter && statusFilter !== 'ALL' ? { rsvpStatus: statusFilter } : {}),
        ...(categoryFilter && categoryFilter !== 'ALL' ? { guestCategory: categoryFilter } : {}),
      },
      include: {
        members: true,
        functionAttendances: { include: { scheduleItem: { select: { id: true, titleEn: true } } } },
        checkInPasses: { where: { status: { not: 'REVOKED' } }, orderBy: { issuedAt: 'desc' }, take: 1 },
        seatAssignments: { include: { table: { select: { id: true, tableName: true, zoneName: true } } } },
        roomAllocations: { include: { room: { include: { property: { select: { hotelName: true } } } } } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const filtered = search
      ? groups.filter(
          (g) =>
            g.displayName.toLowerCase().includes(search) ||
            g.primaryContactName.toLowerCase().includes(search) ||
            g.email.toLowerCase().includes(search) ||
            g.phoneE164.toLowerCase().includes(search),
        )
      : groups;

    res.json({
      ok: true,
      data: {
        eventSlug: event.slug,
        guests: filtered.map((g) => ({
          ...g,
          invitedFunctionIds: safeJsonParse<string[]>(g.invitedFunctionIdsJson, []),
          tags: safeJsonParse<string[]>(g.tagsJson, []),
          personalInvitePath: g.tokenRevokedAt ? null : `/i/${event.slug}/g/${g.inviteToken}`,
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/guests', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      displayName: z.string().trim().min(2).max(140),
      primaryContactName: z.string().trim().max(120).optional().default(''),
      email: z.string().trim().max(160).optional().default(''),
      phoneE164: z.string().trim().max(32).optional().default(''),
      guestCategory: z.string().trim().max(40).optional().default('FAMILY'),
      relationship: z.string().trim().max(80).optional().default(''),
      maxAllowedGuests: z.number().int().min(1).max(50).optional().default(2),
      invitedFunctionIds: z.array(z.string()).optional().default([]),
      preferredLanguage: z.enum(['en', 'bn', 'hi']).optional().default('en'),
      vipTier: z.string().trim().max(40).optional().default('NONE'),
      tags: z.array(z.string().trim().max(40)).max(15).optional().default([]),
      communicationOptOut: z.boolean().optional().default(false),
      internalNotes: z.string().trim().max(400).optional().default(''),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid guest party details.' },
      });
    }

    const inviteToken = generateGuestInviteToken();
    const created = await prisma.guestGroup.create({
      data: {
        eventId: event.id,
        displayName: parsed.data.displayName,
        primaryContactName: parsed.data.primaryContactName || parsed.data.displayName,
        email: parsed.data.email,
        phoneE164: parsed.data.phoneE164,
        guestCategory: parsed.data.guestCategory.toUpperCase(),
        relationship: parsed.data.relationship,
        maxAllowedGuests: parsed.data.maxAllowedGuests,
        invitedFunctionIdsJson: JSON.stringify(parsed.data.invitedFunctionIds),
        preferredLanguage: parsed.data.preferredLanguage,
        invitationStatus: 'LINK_GENERATED',
        inviteToken,
        vipTier: parsed.data.vipTier.toUpperCase(),
        tagsJson: JSON.stringify(parsed.data.tags),
        communicationOptOut: parsed.data.communicationOptOut,
        internalNotes: parsed.data.internalNotes,
      },
    });

    res.status(201).json({
      ok: true,
      data: {
        guest: {
          ...created,
          invitedFunctionIds: parsed.data.invitedFunctionIds,
          tags: parsed.data.tags,
          personalInvitePath: `/i/${event.slug}/g/${created.inviteToken}`,
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.patch('/:eventId/guests/:guestId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.guestGroup.findFirst({
      where: { id: String(req.params.guestId || ''), eventId: event.id, archivedAt: null },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'GUEST_NOT_FOUND', message: 'Guest party not found.' },
      });
    }

    const schema = z.object({
      displayName: z.string().trim().min(2).max(140).optional(),
      primaryContactName: z.string().trim().max(120).optional(),
      email: z.string().trim().max(160).optional(),
      phoneE164: z.string().trim().max(32).optional(),
      guestCategory: z.string().trim().max(40).optional(),
      maxAllowedGuests: z.number().int().min(1).max(50).optional(),
      invitedFunctionIds: z.array(z.string()).optional(),
      preferredLanguage: z.enum(['en', 'bn', 'hi']).optional(),
      vipTier: z.string().trim().max(40).optional(),
      communicationOptOut: z.boolean().optional(),
      internalNotes: z.string().trim().max(400).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid guest update.' },
      });
    }

    const updated = await prisma.guestGroup.update({
      where: { id: existing.id },
      data: {
        displayName: parsed.data.displayName,
        primaryContactName: parsed.data.primaryContactName,
        email: parsed.data.email,
        phoneE164: parsed.data.phoneE164,
        guestCategory: parsed.data.guestCategory?.toUpperCase(),
        maxAllowedGuests: parsed.data.maxAllowedGuests,
        invitedFunctionIdsJson:
          parsed.data.invitedFunctionIds !== undefined
            ? JSON.stringify(parsed.data.invitedFunctionIds)
            : undefined,
        preferredLanguage: parsed.data.preferredLanguage,
        vipTier: parsed.data.vipTier?.toUpperCase(),
        communicationOptOut: parsed.data.communicationOptOut,
        internalNotes: parsed.data.internalNotes,
      },
    });

    res.json({ ok: true, data: { guest: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.delete('/:eventId/guests/:guestId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.guestGroup.findFirst({
      where: { id: String(req.params.guestId || ''), eventId: event.id, archivedAt: null },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'GUEST_NOT_FOUND', message: 'Guest party not found.' },
      });
    }

    await prisma.guestGroup.update({
      where: { id: existing.id },
      data: { archivedAt: new Date(), tokenRevokedAt: new Date() },
    });

    res.json({ ok: true, data: { archived: true }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/guests/:guestId/regenerate-token', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.guestGroup.findFirst({
      where: { id: String(req.params.guestId || ''), eventId: event.id, archivedAt: null },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'GUEST_NOT_FOUND', message: 'Guest party not found.' },
      });
    }

    const nextToken = generateGuestInviteToken();
    const updated = await prisma.guestGroup.update({
      where: { id: existing.id },
      data: { inviteToken: nextToken, tokenRevokedAt: null, invitationStatus: 'LINK_GENERATED' },
    });

    res.json({
      ok: true,
      data: {
        inviteToken: updated.inviteToken,
        personalInvitePath: `/i/${event.slug}/g/${updated.inviteToken}`,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/guests/:guestId/revoke-token', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.guestGroup.findFirst({
      where: { id: String(req.params.guestId || ''), eventId: event.id, archivedAt: null },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'GUEST_NOT_FOUND', message: 'Guest party not found.' },
      });
    }

    await prisma.guestGroup.update({
      where: { id: existing.id },
      data: { tokenRevokedAt: new Date() },
    });

    res.json({ ok: true, data: { revoked: true }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/guests/:guestId/rsvp', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.guestGroup.findFirst({
      where: { id: String(req.params.guestId || ''), eventId: event.id, archivedAt: null },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'GUEST_NOT_FOUND', message: 'Guest party not found.' },
      });
    }

    const updated = await submitGuestRsvp({
      guestGroupId: existing.id,
      rsvpStatus: req.body?.rsvpStatus,
      confirmedPartySize: req.body?.confirmedPartySize,
      tentativePartySize: req.body?.tentativePartySize,
      rsvpMessage: req.body?.rsvpMessage,
      functionCounts: req.body?.functionCounts,
      members: req.body?.members,
      actorType: 'HOST',
      note: req.body?.note || 'Updated by event host',
    });

    res.json({ ok: true, data: { guest: updated }, error: null });
  } catch (err) {
    if (sendServiceError(res, err)) return;
    next(err);
  }
});

// CSV Import Preview & Commit
guestIntelligenceRouter.post('/:eventId/guests/import/preview', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const csvText = String(req.body?.csvText || '').trim();
    if (!csvText || csvText.length > 500_000) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'INVALID_CSV', message: 'Provide valid CSV content (max 500KB).' },
      });
    }

    const parsedCsv = parseCsvText(csvText);
    if (parsedCsv.headers.length === 0 || parsedCsv.rows.length === 0) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'EMPTY_CSV', message: 'CSV must include a header row and at least one guest row.' },
      });
    }

    const headers = parsedCsv.headers.map((h) => h.trim());
    const existingGuests = await prisma.guestGroup.findMany({
      where: { eventId: event.id, archivedAt: null },
      select: { displayName: true, email: true, phoneE164: true },
    });
    const existingPhones = new Set(existingGuests.map((g) => g.phoneE164.trim()).filter(Boolean));
    const existingEmails = new Set(existingGuests.map((g) => g.email.trim().toLowerCase()).filter(Boolean));

    const findHeader = (candidates: string[]) =>
      headers.find((h) => candidates.some((c) => h.toLowerCase().includes(c))) || null;

    const nameKey = findHeader(['name', 'party', 'guest', 'family']) || headers[0];
    const phoneKey = findHeader(['phone', 'mobile', 'tel']);
    const emailKey = findHeader(['email', 'mail']);
    const catKey = findHeader(['category', 'side', 'group']);
    const maxKey = findHeader(['max', 'allowed', 'seats', 'size', 'guests']);
    const vipKey = findHeader(['vip', 'tier']);
    const langKey = findHeader(['lang', 'locale']);

    const previewRows = parsedCsv.rows.slice(0, 500).map((rowObj, idx) => {
      const displayName = (rowObj[nameKey] || '').trim();
      const phoneE164 = phoneKey ? (rowObj[phoneKey] || '').trim() : '';
      const email = emailKey ? (rowObj[emailKey] || '').trim() : '';
      const guestCategory = (catKey ? (rowObj[catKey] || '').trim().toUpperCase() : '') || 'FAMILY';
      const maxParsed = maxKey ? Number(rowObj[maxKey]) : 2;
      const maxAllowedGuests =
        Number.isInteger(maxParsed) && maxParsed >= 1 && maxParsed <= 50 ? maxParsed : 2;
      const vipTier = (vipKey ? (rowObj[vipKey] || '').trim().toUpperCase() : '') || 'NONE';
      const langRaw = (langKey ? (rowObj[langKey] || '').trim().toLowerCase() : '') || 'en';
      const preferredLanguage = langRaw === 'bn' || langRaw === 'hi' ? langRaw : 'en';

      const duplicate =
        (phoneE164 && existingPhones.has(phoneE164)) ||
        (email && existingEmails.has(email.toLowerCase()));
      const valid = displayName.length >= 2;

      return {
        rowNumber: idx + 2,
        displayName,
        phoneE164,
        email,
        guestCategory,
        maxAllowedGuests,
        vipTier,
        preferredLanguage,
        valid,
        duplicate: Boolean(duplicate),
        issue: !valid ? 'Missing guest/party name' : duplicate ? 'Duplicate phone or email already in list' : null,
      };
    });

    res.json({
      ok: true,
      data: {
        headers,
        totalRows: previewRows.length,
        validCount: previewRows.filter((r) => r.valid && !r.duplicate).length,
        duplicateCount: previewRows.filter((r) => r.duplicate).length,
        invalidCount: previewRows.filter((r) => !r.valid).length,
        rows: previewRows,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/guests/import/commit', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      rows: z
        .array(
          z.object({
            displayName: z.string().trim().min(2).max(140),
            phoneE164: z.string().trim().max(32).optional().default(''),
            email: z.string().trim().max(160).optional().default(''),
            guestCategory: z.string().trim().max(40).optional().default('FAMILY'),
            maxAllowedGuests: z.number().int().min(1).max(50).optional().default(2),
            vipTier: z.string().trim().max(40).optional().default('NONE'),
            preferredLanguage: z.enum(['en', 'bn', 'hi']).optional().default('en'),
          }),
        )
        .min(1)
        .max(500),
      skipDuplicates: z.boolean().optional().default(true),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid import rows.' },
      });
    }

    const existing = await prisma.guestGroup.findMany({
      where: { eventId: event.id, archivedAt: null },
      select: { phoneE164: true, email: true },
    });
    const seenPhones = new Set(existing.map((e) => e.phoneE164.trim()).filter(Boolean));
    const seenEmails = new Set(existing.map((e) => e.email.trim().toLowerCase()).filter(Boolean));

    const toCreate = [];
    let skipped = 0;

    for (const r of parsed.data.rows) {
      const isDup =
        (r.phoneE164 && seenPhones.has(r.phoneE164)) ||
        (r.email && seenEmails.has(r.email.toLowerCase()));
      if (isDup && parsed.data.skipDuplicates) {
        skipped += 1;
        continue;
      }
      if (r.phoneE164) seenPhones.add(r.phoneE164);
      if (r.email) seenEmails.add(r.email.toLowerCase());

      toCreate.push({
        eventId: event.id,
        displayName: r.displayName,
        primaryContactName: r.displayName,
        phoneE164: r.phoneE164,
        email: r.email,
        guestCategory: r.guestCategory.toUpperCase(),
        maxAllowedGuests: r.maxAllowedGuests,
        vipTier: r.vipTier.toUpperCase(),
        preferredLanguage: r.preferredLanguage,
        invitationStatus: 'LINK_GENERATED',
        inviteToken: generateGuestInviteToken(),
      });
    }

    if (toCreate.length > 0) {
      await prisma.guestGroup.createMany({ data: toCreate });
    }

    res.status(201).json({
      ok: true,
      data: { importedCount: toCreate.length, skippedCount: skipped },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4. FORMULA-SAFE UTF-8 BOM CSV EXPORTS (ALL REPORT TYPES)
// ============================================================================
guestIntelligenceRouter.get('/:eventId/exports/:reportType.csv', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const reportType = String(req.params.reportType || '').toLowerCase();
    let headers: string[] = [];
    let rows: Array<Array<string | number | boolean | null>> = [];

    if (reportType === 'master_guests' || reportType === 'rsvp_summary') {
      const guests = await prisma.guestGroup.findMany({
        where: { eventId: event.id, archivedAt: null },
        include: { members: true },
        orderBy: { createdAt: 'asc' },
      });
      headers = [
        'Guest Party',
        'Primary Contact',
        'Category',
        'VIP Tier',
        'Max Allowed',
        'RSVP Status',
        'Confirmed Guests',
        'Tentative Guests',
        'Phone',
        'Email',
        'Language',
        'Food Preferences',
        'Allergies',
        'RSVP Message',
      ];
      rows = guests.map((g) => [
        g.displayName,
        g.primaryContactName,
        g.guestCategory,
        g.vipTier,
        g.maxAllowedGuests,
        g.rsvpStatus,
        g.confirmedPartySize,
        g.tentativePartySize,
        g.phoneE164,
        g.email,
        g.preferredLanguage,
        g.members.map((m) => m.foodPreference).join(' | '),
        g.members
          .flatMap((m) => safeJsonParse<string[]>(m.allergiesJson, []))
          .join(' | '),
        g.rsvpMessage,
      ]);
    } else if (reportType === 'catering_food') {
      const catering = await computeCateringIntelligence(event.id);
      headers = [
        'Meal Session',
        'Meal Type',
        'Confirmed Guests',
        'Staff Meals',
        'Vendor Meals',
        'Buffer %',
        'Recommended Plates',
        'Per Plate (INR)',
        'Estimated Cost (INR)',
      ];
      rows = catering.sessions.map((s) => [
        s.title,
        s.mealType,
        s.confirmedGuests,
        s.staffMealCount,
        s.vendorMealCount,
        s.bufferPercentage,
        s.recommendedPlates,
        (s.perPlateCostMinor / 100).toFixed(2),
        (s.estimatedCostMinor / 100).toFixed(2),
      ]);
    } else if (reportType === 'seating_plan') {
      const assignments = await prisma.seatAssignment.findMany({
        where: { eventId: event.id },
        include: { table: true, guestGroup: true, guestMember: true },
        orderBy: [{ table: { tableName: 'asc' } }, { seatNumber: 'asc' }],
      });
      headers = ['Zone', 'Table', 'Seat #', 'Guest Party', 'Guest Member', 'VIP Tier', 'Locked'];
      rows = assignments.map((a) => [
        a.table.zoneName,
        a.table.tableName,
        a.seatNumber,
        a.guestGroup.displayName,
        a.guestMember?.displayName || a.provisionalLabel,
        a.guestGroup.vipTier,
        a.isLocked ? 'YES' : 'NO',
      ]);
    } else if (reportType === 'accommodation') {
      const allocs = await prisma.roomAllocation.findMany({
        where: { room: { property: { eventId: event.id } } },
        include: { room: { include: { property: true } }, guestGroup: true },
        orderBy: { checkInDate: 'asc' },
      });
      headers = ['Hotel', 'Room', 'Type', 'Guest Party', 'Occupants', 'Check-In', 'Check-Out', 'Status'];
      rows = allocs.map((a) => [
        a.room.property.hotelName,
        a.room.roomReference,
        a.room.roomType,
        a.guestGroup.displayName,
        a.occupantCount,
        a.checkInDate,
        a.checkOutDate,
        a.status,
      ]);
    } else if (reportType === 'transport') {
      const trips = await prisma.transportRequest.findMany({
        where: { eventId: event.id },
        include: { guestGroup: true, vehicle: true, driver: true },
        orderBy: { pickupDateTime: 'asc' },
      });
      headers = [
        'Guest Party',
        'Trip Type',
        'Passengers',
        'Pickup',
        'Drop',
        'Pickup Time',
        'Vehicle',
        'Driver',
        'Status',
      ];
      rows = trips.map((t) => [
        t.guestGroup.displayName,
        t.tripType,
        t.passengerCount,
        t.pickupLocation,
        t.dropLocation,
        t.pickupDateTime.toISOString(),
        t.vehicle?.registrationReference || 'Unassigned',
        t.driver?.displayName || 'Unassigned',
        t.status,
      ]);
    } else if (reportType === 'budget') {
      const budget = await computeEventBudgetSummary(event.id);
      headers = [
        'Category',
        'Description',
        'Qty',
        'Estimated (INR)',
        'Committed (INR)',
        'Actual (INR)',
        'Paid (INR)',
        'Status',
      ];
      rows = budget.expenses.map((e) => [
        e.category,
        e.description,
        e.quantity,
        (e.estimatedMinor / 100).toFixed(2),
        (e.committedMinor / 100).toFixed(2),
        (e.actualMinor / 100).toFixed(2),
        (e.paidMinor / 100).toFixed(2),
        e.status,
      ]);
    } else {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'UNKNOWN_REPORT', message: `Unsupported report type "${reportType}".` },
      });
    }

    const csv = buildSafeCsvWithBom(headers, rows);
    const filename = sanitizeDownloadFilename(`starvnt-${event.slug}-${reportType}.csv`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 5. CATERING & FOOD PREFERENCE INTELLIGENCE
// ============================================================================
guestIntelligenceRouter.get('/:eventId/catering', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;
    const data = await computeCateringIntelligence(event.id);
    res.json({ ok: true, data, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/catering', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      title: z.string().trim().min(2).max(140),
      mealType: z.string().trim().max(40).optional().default('DINNER'),
      scheduleItemId: z.string().nullable().optional(),
      scheduledTime: z.string().trim().max(80).optional().default(''),
      staffMealCount: z.number().int().min(0).max(5000).optional().default(0),
      vendorMealCount: z.number().int().min(0).max(5000).optional().default(0),
      bufferPercentage: z.number().min(0).max(100).optional().default(5),
      perPlateCostMinor: z.number().int().min(0).max(50_000_000).optional().default(0),
      vegPlateCostMinor: z.number().int().min(0).max(50_000_000).nullable().optional(),
      nonVegPlateCostMinor: z.number().int().min(0).max(50_000_000).nullable().optional(),
      menuItems: z.array(z.string().trim().max(80)).max(30).optional().default([]),
      notes: z.string().trim().max(400).optional().default(''),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid meal session.' },
      });
    }

    const created = await prisma.mealSession.create({
      data: {
        eventId: event.id,
        scheduleItemId: parsed.data.scheduleItemId || null,
        title: parsed.data.title,
        mealType: parsed.data.mealType.toUpperCase(),
        scheduledTime: parsed.data.scheduledTime,
        staffMealCount: parsed.data.staffMealCount,
        vendorMealCount: parsed.data.vendorMealCount,
        bufferPercentage: parsed.data.bufferPercentage,
        perPlateCostMinor: parsed.data.perPlateCostMinor,
        vegPlateCostMinor: parsed.data.vegPlateCostMinor ?? null,
        nonVegPlateCostMinor: parsed.data.nonVegPlateCostMinor ?? null,
        menuItemsJson: JSON.stringify(parsed.data.menuItems),
        notes: parsed.data.notes,
      },
    });

    res.status(201).json({ ok: true, data: { session: created }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/catering/:sessionId/link-budget', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const expense = await linkCateringSessionToBudget(event.id, String(req.params.sessionId || ''));
    res.json({ ok: true, data: { expense }, error: null });
  } catch (err) {
    if (sendServiceError(res, err)) return;
    next(err);
  }
});

// ============================================================================
// 6. SMART SEATING STUDIO + AURA+ DETERMINISTIC OPTIMIZER
// ============================================================================
guestIntelligenceRouter.get('/:eventId/seating', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const tables = await prisma.seatingTable.findMany({
      where: { eventId: event.id },
      include: {
        assignments: {
          include: {
            guestGroup: { select: { id: true, displayName: true, vipTier: true, guestCategory: true } },
            guestMember: { select: { id: true, displayName: true, foodPreference: true } },
          },
          orderBy: { seatNumber: 'asc' },
        },
      },
      orderBy: [{ zoneName: 'asc' }, { tableName: 'asc' }],
    });

    res.json({ ok: true, data: { tables }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/seating/tables', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      zoneName: z.string().trim().min(1).max(80).optional().default('Main Hall'),
      tableName: z.string().trim().min(1).max(80),
      tableShape: z.string().trim().max(30).optional().default('ROUND'),
      capacity: z.number().int().min(1).max(100).optional().default(8),
      scheduleItemId: z.string().nullable().optional(),
      isLocked: z.boolean().optional().default(false),
      isVipReserved: z.boolean().optional().default(false),
      accessibleSeats: z.number().int().min(0).max(50).optional().default(0),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid table definition.' },
      });
    }

    const table = await prisma.seatingTable.create({
      data: {
        eventId: event.id,
        scheduleItemId: parsed.data.scheduleItemId || null,
        zoneName: parsed.data.zoneName,
        tableName: parsed.data.tableName,
        tableShape: parsed.data.tableShape.toUpperCase(),
        capacity: parsed.data.capacity,
        isLocked: parsed.data.isLocked,
        isVipReserved: parsed.data.isVipReserved,
        accessibleSeats: parsed.data.accessibleSeats,
      },
    });

    res.status(201).json({ ok: true, data: { table }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.patch('/:eventId/seating/tables/:tableId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.seatingTable.findFirst({
      where: { id: String(req.params.tableId || ''), eventId: event.id },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'TABLE_NOT_FOUND', message: 'Seating table not found.' },
      });
    }

    const updated = await prisma.seatingTable.update({
      where: { id: existing.id },
      data: {
        isLocked: typeof req.body?.isLocked === 'boolean' ? req.body.isLocked : undefined,
        isVipReserved: typeof req.body?.isVipReserved === 'boolean' ? req.body.isVipReserved : undefined,
        tableName: typeof req.body?.tableName === 'string' ? req.body.tableName.trim().slice(0, 80) : undefined,
      },
    });
    res.json({ ok: true, data: { table: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/seating/assignments', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const assignment = await assignGuestSeat({
      eventId: event.id,
      tableId: String(req.body?.tableId || ''),
      guestGroupId: String(req.body?.guestGroupId || ''),
      guestMemberId: req.body?.guestMemberId || null,
      seatNumber: Number(req.body?.seatNumber),
      scheduleItemId: req.body?.scheduleItemId || null,
      provisionalLabel: req.body?.provisionalLabel,
      isLocked: Boolean(req.body?.isLocked),
    });

    res.status(201).json({ ok: true, data: { assignment }, error: null });
  } catch (err) {
    if (sendServiceError(res, err)) return;
    next(err);
  }
});

guestIntelligenceRouter.delete('/:eventId/seating/assignments/:assignmentId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.seatAssignment.findFirst({
      where: { id: String(req.params.assignmentId || ''), eventId: event.id },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Seat assignment not found.' },
      });
    }
    await prisma.seatAssignment.delete({ where: { id: existing.id } });
    res.json({ ok: true, data: { removed: true }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/seating/aura-proposal', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const proposal = await generateDeterministicSeatingProposal(event.id, req.body?.scheduleItemId || null);
    res.json({ ok: true, data: proposal, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/seating/apply-proposal', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const created = await applySeatingProposal(
      event.id,
      req.body?.placements || [],
      req.body?.scheduleItemId || null,
    );
    res.status(201).json({ ok: true, data: { appliedCount: created.length, assignments: created }, error: null });
  } catch (err) {
    if (sendServiceError(res, err)) return;
    next(err);
  }
});

// ============================================================================
// 7. STAY INTELLIGENCE (ACCOMMODATION)
// ============================================================================
guestIntelligenceRouter.get('/:eventId/accommodation', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const properties = await prisma.accommodationProperty.findMany({
      where: { eventId: event.id },
      include: {
        rooms: {
          include: {
            allocations: {
              include: { guestGroup: { select: { id: true, displayName: true, vipTier: true } } },
              orderBy: { checkInDate: 'asc' },
            },
          },
          orderBy: { roomReference: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ ok: true, data: { properties }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/accommodation/properties', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      hotelName: z.string().trim().min(2).max(140),
      address: z.string().trim().max(240).optional().default(''),
      contactInfo: z.string().trim().max(120).optional().default(''),
      contractedRoomCount: z.number().int().min(0).max(5000).optional().default(0),
      bookingStatus: z.string().trim().max(30).optional().default('RESERVED'),
      notes: z.string().trim().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid property.' },
      });
    }

    const property = await prisma.accommodationProperty.create({
      data: { eventId: event.id, ...parsed.data },
    });
    res.status(201).json({ ok: true, data: { property }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/accommodation/rooms', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      propertyId: z.string().min(1),
      roomReference: z.string().trim().min(1).max(60),
      roomType: z.string().trim().max(30).optional().default('DOUBLE'),
      capacity: z.number().int().min(1).max(20).optional().default(2),
      nightlyRateMinor: z.number().int().min(0).max(50_000_000).optional().default(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid room details.' },
      });
    }

    const prop = await prisma.accommodationProperty.findFirst({
      where: { id: parsed.data.propertyId, eventId: event.id },
    });
    if (!prop) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'PROPERTY_NOT_FOUND', message: 'Hotel property not found for this event.' },
      });
    }

    const room = await prisma.accommodationRoom.create({
      data: {
        propertyId: prop.id,
        roomReference: parsed.data.roomReference,
        roomType: parsed.data.roomType.toUpperCase(),
        capacity: parsed.data.capacity,
        nightlyRateMinor: parsed.data.nightlyRateMinor,
      },
    });
    res.status(201).json({ ok: true, data: { room }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/accommodation/allocations', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const allocation = await createRoomAllocationSafe({
      eventId: event.id,
      roomId: String(req.body?.roomId || ''),
      guestGroupId: String(req.body?.guestGroupId || ''),
      occupantCount: Number(req.body?.occupantCount || 1),
      checkInDate: String(req.body?.checkInDate || ''),
      checkOutDate: String(req.body?.checkOutDate || ''),
      status: req.body?.status,
      notes: req.body?.notes,
    });
    res.status(201).json({ ok: true, data: { allocation }, error: null });
  } catch (err) {
    if (sendServiceError(res, err)) return;
    next(err);
  }
});

guestIntelligenceRouter.patch('/:eventId/accommodation/allocations/:allocationId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.roomAllocation.findFirst({
      where: { id: String(req.params.allocationId || ''), room: { property: { eventId: event.id } } },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Room allocation not found.' },
      });
    }

    const status = String(req.body?.status || '').toUpperCase();
    const updated = await prisma.roomAllocation.update({
      where: { id: existing.id },
      data: { status: status || existing.status },
    });
    res.json({ ok: true, data: { allocation: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 8. MOBILITY INTELLIGENCE (TRANSPORT)
// ============================================================================
guestIntelligenceRouter.get('/:eventId/transport', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const [vehicles, drivers, trips] = await Promise.all([
      prisma.transportVehicle.findMany({ where: { eventId: event.id }, orderBy: { createdAt: 'asc' } }),
      prisma.transportDriver.findMany({ where: { eventId: event.id }, orderBy: { createdAt: 'asc' } }),
      prisma.transportRequest.findMany({
        where: { eventId: event.id },
        include: {
          guestGroup: { select: { id: true, displayName: true, vipTier: true } },
          vehicle: true,
          driver: true,
        },
        orderBy: { pickupDateTime: 'asc' },
      }),
    ]);

    res.json({ ok: true, data: { vehicles, drivers, trips }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/transport/vehicles', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      vehicleType: z.string().trim().max(40).optional().default('SEDAN'),
      registrationReference: z.string().trim().min(2).max(60),
      passengerCapacity: z.number().int().min(1).max(80).optional().default(4),
      luggageCapacity: z.number().int().min(0).max(80).optional().default(3),
      estimatedCostMinor: z.number().int().min(0).max(50_000_000).optional().default(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid vehicle.' },
      });
    }

    const vehicle = await prisma.transportVehicle.create({
      data: { eventId: event.id, ...parsed.data, vehicleType: parsed.data.vehicleType.toUpperCase() },
    });
    res.status(201).json({ ok: true, data: { vehicle }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/transport/drivers', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      displayName: z.string().trim().min(2).max(100),
      authorizedContact: z.string().trim().max(40).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Valid driver name required.' },
      });
    }

    const driver = await prisma.transportDriver.create({
      data: { eventId: event.id, ...parsed.data },
    });
    res.status(201).json({ ok: true, data: { driver }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/transport/trips', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const trip = await createTransportTripSafe({
      eventId: event.id,
      guestGroupId: String(req.body?.guestGroupId || ''),
      tripType: String(req.body?.tripType || 'AIRPORT_PICKUP').toUpperCase(),
      passengerCount: Number(req.body?.passengerCount || 1),
      pickupLocation: String(req.body?.pickupLocation || ''),
      dropLocation: String(req.body?.dropLocation || ''),
      pickupDateTime: new Date(req.body?.pickupDateTime),
      estimatedEndAt: new Date(req.body?.estimatedEndAt),
      flightOrTrainRef: req.body?.flightOrTrainRef,
      luggageNotes: req.body?.luggageNotes,
      accessibilityNotes: req.body?.accessibilityNotes,
      vehicleId: req.body?.vehicleId || null,
      driverId: req.body?.driverId || null,
    });
    res.status(201).json({ ok: true, data: { trip }, error: null });
  } catch (err) {
    if (sendServiceError(res, err)) return;
    next(err);
  }
});

guestIntelligenceRouter.patch('/:eventId/transport/trips/:tripId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.transportRequest.findFirst({
      where: { id: String(req.params.tripId || ''), eventId: event.id },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Transport trip not found.' },
      });
    }

    const updated = await prisma.transportRequest.update({
      where: { id: existing.id },
      data: {
        status: req.body?.status ? String(req.body.status).toUpperCase() : existing.status,
      },
    });
    res.json({ ok: true, data: { trip: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 9. DIGITAL GUESTPASS & PARTIAL GROUP QR CHECK-IN
// ============================================================================
guestIntelligenceRouter.get('/:eventId/checkin', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const [passes, logs, summary] = await Promise.all([
      prisma.guestCheckInPass.findMany({
        where: { eventId: event.id },
        include: { guestGroup: { select: { id: true, displayName: true, vipTier: true, guestCategory: true } } },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.guestCheckInLog.findMany({
        where: { eventId: event.id },
        include: {
          pass: { select: { passReference: true, guestGroup: { select: { displayName: true } } } },
          scheduleItem: { select: { titleEn: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      computeEventRsvpSummary(event.id),
    ]);

    res.json({
      ok: true,
      data: {
        passes,
        logs,
        summary: {
          uniqueConfirmedGuests: summary.uniqueConfirmedGuests,
          totalCheckedInGuests: summary.totalCheckedInGuests,
          checkInRatePct: summary.checkInRatePct,
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/checkin/issue/:guestGroupId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const pass = await ensureGuestPassForGroup(event.id, String(req.params.guestGroupId || ''));
    const qrSvg = await generateCouponQrSvg(pass.qrPayloadSigned);
    res.status(201).json({ ok: true, data: { pass, qrSvg }, error: null });
  } catch (err) {
    if (sendServiceError(res, err)) return;
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/checkin/scan', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const result = await processGuestPassCheckIn({
      eventId: event.id,
      qrOrReference: String(req.body?.qrOrReference || ''),
      arrivedCount: Number(req.body?.arrivedCount ?? 1),
      scheduleItemId: req.body?.scheduleItemId || null,
      checkedInById: req.user!.sub,
      method: req.body?.method === 'MANUAL' ? 'MANUAL' : 'QR_SCAN',
      notes: req.body?.notes,
    });

    res.json({ ok: true, data: result, error: null });
  } catch (err) {
    if (sendServiceError(res, err)) return;
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/checkin/passes/:passId/revoke', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.guestCheckInPass.findFirst({
      where: { id: String(req.params.passId || ''), eventId: event.id },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'PASS_NOT_FOUND', message: 'GuestPass not found.' },
      });
    }

    const updated = await prisma.guestCheckInPass.update({
      where: { id: existing.id },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    res.json({ ok: true, data: { pass: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 10. ROYAL HOSPITALITY VIP TASKS
// ============================================================================
guestIntelligenceRouter.get('/:eventId/hospitality', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const tasks = await prisma.hospitalityTask.findMany({
      where: { eventId: event.id },
      include: { guestGroup: { select: { id: true, displayName: true, vipTier: true, guestCategory: true } } },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ ok: true, data: { tasks }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/hospitality', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      guestGroupId: z.string().min(1),
      assignedStaff: z.string().trim().max(100).optional().default(''),
      taskType: z.string().trim().max(40).optional().default('WELCOME_KIT'),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional().default('HIGH'),
      notes: z.string().trim().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid VIP task.' },
      });
    }

    const group = await prisma.guestGroup.findFirst({
      where: { id: parsed.data.guestGroupId, eventId: event.id, archivedAt: null },
    });
    if (!group) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'GUEST_NOT_FOUND', message: 'Guest party not found.' },
      });
    }

    const task = await prisma.hospitalityTask.create({
      data: {
        eventId: event.id,
        guestGroupId: group.id,
        assignedStaff: parsed.data.assignedStaff,
        taskType: parsed.data.taskType.toUpperCase(),
        priority: parsed.data.priority,
        notes: parsed.data.notes,
      },
      include: { guestGroup: { select: { id: true, displayName: true, vipTier: true } } },
    });
    res.status(201).json({ ok: true, data: { task }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.patch('/:eventId/hospitality/:taskId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.hospitalityTask.findFirst({
      where: { id: String(req.params.taskId || ''), eventId: event.id },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Hospitality task not found.' },
      });
    }

    const updated = await prisma.hospitalityTask.update({
      where: { id: existing.id },
      data: {
        status: req.body?.status ? String(req.body.status).toUpperCase() : existing.status,
        assignedStaff:
          typeof req.body?.assignedStaff === 'string' ? req.body.assignedStaff.trim().slice(0, 100) : undefined,
      },
    });
    res.json({ ok: true, data: { task: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 11. SMART BUDGET & EXPENSE INTELLIGENCE
// ============================================================================
guestIntelligenceRouter.get('/:eventId/budget', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const whatIfDelta = Number(req.query.whatIfDelta || 0);
    const data = await computeEventBudgetSummary(event.id, whatIfDelta);
    res.json({ ok: true, data, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/budget', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      category: z.string().trim().min(2).max(40).optional().default('MISCELLANEOUS'),
      description: z.string().trim().min(2).max(180),
      quantity: z.number().int().min(1).max(100000).optional().default(1),
      unitCostMinor: z.number().int().min(0).max(500_000_000).optional().default(0),
      estimatedMinor: z.number().int().min(0).max(500_000_000).optional().default(0),
      approvedMinor: z.number().int().min(0).max(500_000_000).optional().default(0),
      committedMinor: z.number().int().min(0).max(500_000_000).optional().default(0),
      actualMinor: z.number().int().min(0).max(500_000_000).optional().default(0),
      paidMinor: z.number().int().min(0).max(500_000_000).optional().default(0),
      status: z.string().trim().max(30).optional().default('ESTIMATED'),
      dueDate: z.string().trim().max(20).optional().default(''),
      notes: z.string().trim().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid expense.' },
      });
    }

    const expense = await prisma.budgetExpense.create({
      data: {
        eventId: event.id,
        ...parsed.data,
        category: parsed.data.category.toUpperCase(),
        status: parsed.data.status.toUpperCase(),
      },
    });
    res.status(201).json({ ok: true, data: { expense }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.patch('/:eventId/budget/:expenseId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.budgetExpense.findFirst({
      where: { id: String(req.params.expenseId || ''), eventId: event.id },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Budget expense not found.' },
      });
    }

    const updated = await prisma.budgetExpense.update({
      where: { id: existing.id },
      data: {
        paidMinor: typeof req.body?.paidMinor === 'number' ? Math.max(0, Math.round(req.body.paidMinor)) : undefined,
        actualMinor:
          typeof req.body?.actualMinor === 'number' ? Math.max(0, Math.round(req.body.actualMinor)) : undefined,
        committedMinor:
          typeof req.body?.committedMinor === 'number'
            ? Math.max(0, Math.round(req.body.committedMinor))
            : undefined,
        status: req.body?.status ? String(req.body.status).toUpperCase() : undefined,
      },
    });
    res.json({ ok: true, data: { expense: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 12. STARVNT CONNECT — REMINDERS & COMMUNICATION QUEUE
// ============================================================================
guestIntelligenceRouter.get('/:eventId/communications', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const jobs = await prisma.guestCommunicationJob.findMany({
      where: { eventId: event.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ ok: true, data: { jobs }, error: null });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.post('/:eventId/communications', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const schema = z.object({
      category: z.string().trim().max(40).optional().default('RSVP_REMINDER'),
      channel: z.enum(['MANUAL_SHARE', 'EMAIL', 'SMS', 'WHATSAPP_BUSINESS', 'IN_APP']).optional().default('MANUAL_SHARE'),
      targetSegment: z
        .enum(['ALL', 'PENDING_RSVP', 'CONFIRMED', 'VIP', 'TRANSPORT_REQUIRED', 'ACCOMMODATION_REQUIRED'])
        .optional()
        .default('PENDING_RSVP'),
      locale: z.enum(['en', 'bn', 'hi']).optional().default('en'),
      customBody: z.string().trim().max(1000).optional(),
      scheduledFor: z.string().nullable().optional(),
      baseOrigin: z.string().trim().max(160).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid reminder job payload.' },
      });
    }

    const allGroups = await prisma.guestGroup.findMany({
      where: { eventId: event.id, archivedAt: null, communicationOptOut: false },
      include: { members: true },
    });

    const recipients = allGroups.filter((g) => {
      if (parsed.data.targetSegment === 'PENDING_RSVP') return g.rsvpStatus === 'PENDING';
      if (parsed.data.targetSegment === 'CONFIRMED') return g.rsvpStatus === 'ATTENDING';
      if (parsed.data.targetSegment === 'VIP') return g.vipTier !== 'NONE';
      if (parsed.data.targetSegment === 'TRANSPORT_REQUIRED') return g.members.some((m) => m.transportRequired);
      if (parsed.data.targetSegment === 'ACCOMMODATION_REQUIRED') return g.members.some((m) => m.accommodationRequired);
      return true;
    });

    const origin = parsed.data.baseOrigin || 'https://www.starvnt.com';
    const sampleUrl = `${origin}/i/${event.slug}/g/${recipients[0]?.inviteToken || 'personal-token'}`;
    const template = buildLocalizedReminderCopy({
      locale: parsed.data.locale,
      guestName: '{{Guest Name}}',
      eventTitle: event.title,
      rsvpUrl: sampleUrl,
      category: parsed.data.category,
    });

    const bodyText = parsed.data.customBody?.trim() || template.body;
    const isExternalProvider = ['EMAIL', 'SMS', 'WHATSAPP_BUSINESS'].includes(parsed.data.channel);
    const providerNote = isExternalProvider
      ? 'External delivery credentials are not configured in this workspace; personalized copy-ready messages are generated below for manual sending without fake delivery claims.'
      : 'Copy-ready personalized invite & reminder messages prepared respecting guest opt-out preferences.';

    const job = await prisma.guestCommunicationJob.create({
      data: {
        eventId: event.id,
        category: parsed.data.category.toUpperCase(),
        channel: parsed.data.channel,
        targetSegment: parsed.data.targetSegment,
        locale: parsed.data.locale,
        subject: template.subject,
        body: bodyText,
        recipientCount: recipients.length,
        scheduledFor: parsed.data.scheduledFor ? new Date(parsed.data.scheduledFor) : null,
        status: parsed.data.scheduledFor ? 'SCHEDULED' : 'MANUAL_READY',
        providerNote,
        createdById: req.user!.sub,
      },
    });

    const personalizedMessages = recipients.slice(0, 50).map((g) => {
      const link = `${origin}/i/${event.slug}/g/${g.inviteToken}`;
      const msg = buildLocalizedReminderCopy({
        locale: parsed.data.locale,
        guestName: g.displayName,
        eventTitle: event.title,
        rsvpUrl: link,
        category: parsed.data.category,
      });
      return {
        guestGroupId: g.id,
        displayName: g.displayName,
        phoneE164: g.phoneE164,
        personalLink: link,
        message: parsed.data.customBody?.trim()
          ? `${parsed.data.customBody.trim()}\n${link}`
          : msg.body,
      };
    });

    res.status(201).json({
      ok: true,
      data: { job, personalizedMessages, optedOutExcluded: true },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

guestIntelligenceRouter.patch('/:eventId/communications/:jobId/cancel', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const existing = await prisma.guestCommunicationJob.findFirst({
      where: { id: String(req.params.jobId || ''), eventId: event.id },
    });
    if (!existing) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'NOT_FOUND', message: 'Communication job not found.' },
      });
    }
    const updated = await prisma.guestCommunicationJob.update({
      where: { id: existing.id },
      data: { status: 'CANCELLED' },
    });
    res.json({ ok: true, data: { job: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 13. GROUNDED AURA+ EVENT INTELLIGENCE COPILOT
// ============================================================================
guestIntelligenceRouter.post('/:eventId/aura/chat', async (req: AuthenticatedRequest, res, next) => {
  try {
    const event = await requireEventAccess(req, res, String(req.params.eventId || ''));
    if (!event) return;

    const result = await runGroundedAuraEventCopilot({
      eventId: event.id,
      eventTitle: event.title,
      question: String(req.body?.question || ''),
      locale: String(req.body?.locale || 'en'),
    });
    res.json({ ok: true, data: result, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 14. PUBLIC PERSONALIZED GUEST RSVP ROUTES (/api/public/rsvp/:guestToken)
// ============================================================================
publicGuestRsvpRouter.get('/:guestToken', publicRsvpLimiter, async (req, res, next) => {
  try {
    const token = String(req.params.guestToken || '').trim();
    if (!token || token.length < 10) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'INVALID_INVITE_LINK', message: 'This invitation link is invalid or expired.' },
      });
    }

    const group = await prisma.guestGroup.findFirst({
      where: { inviteToken: token, archivedAt: null },
      include: {
        event: {
          include: {
            scheduleItems: { orderBy: { sortOrder: 'asc' } },
          },
        },
        members: true,
        functionAttendances: true,
        checkInPasses: { where: { status: { not: 'REVOKED' } }, orderBy: { issuedAt: 'desc' }, take: 1 },
      },
    });

    if (!group || group.tokenRevokedAt) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'INVITE_REVOKED_OR_INVALID', message: 'This personalized invitation link is no longer active.' },
      });
    }

    // Mark invitation opened
    if (group.invitationStatus === 'NOT_SENT' || group.invitationStatus === 'LINK_GENERATED' || group.invitationStatus === 'SENT') {
      await prisma.guestGroup
        .update({ where: { id: group.id }, data: { invitationStatus: 'OPENED' } })
        .catch(() => {});
    }

    const invitedIds = safeJsonParse<string[]>(group.invitedFunctionIdsJson, []);
    const functions =
      invitedIds.length > 0
        ? group.event.scheduleItems.filter((f) => invitedIds.includes(f.id))
        : group.event.scheduleItems.filter((f) => f.rsvpEnabled);

    const activePass = group.checkInPasses[0] || null;
    const passQrSvg = activePass ? await generateCouponQrSvg(activePass.qrPayloadSigned) : null;

    res.json({
      ok: true,
      data: {
        event: {
          id: group.event.id,
          slug: group.event.slug,
          title: group.event.titleEn || 'Celebration',
          subtitle: group.event.subtitleEn || '',
          categoryKey: group.event.categoryKey,
          themeKey: group.event.themeKey,
          venueName: group.event.venueName || '',
          city: group.event.venueAddress || '',
          eventStartUtc: group.event.startUtc ? group.event.startUtc.toISOString() : '',
          defaultLocale: group.event.defaultLocale,
        },
        guest: {
          displayName: group.displayName,
          maxAllowedGuests: group.maxAllowedGuests,
          preferredLanguage: group.preferredLanguage,
          rsvpStatus: group.rsvpStatus,
          confirmedPartySize: group.confirmedPartySize,
          tentativePartySize: group.tentativePartySize,
          rsvpMessage: group.rsvpMessage,
          rsvpUpdatedAt: group.rsvpUpdatedAt,
          vipTier: group.vipTier,
          members: group.members.map((m) => ({
            id: m.id,
            displayName: m.displayName,
            attendanceStatus: m.attendanceStatus,
            foodPreference: m.foodPreference,
            allergies: safeJsonParse<string[]>(m.allergiesJson, []),
            dietaryNotes: m.dietaryNotes,
            accessibilityNeeds: m.accessibilityNeeds,
            isChild: m.isChild,
            accommodationRequired: m.accommodationRequired,
            transportRequired: m.transportRequired,
          })),
          functionAttendances: group.functionAttendances.map((fa) => ({
            scheduleItemId: fa.scheduleItemId,
            confirmedCount: fa.confirmedCount,
            tentativeCount: fa.tentativeCount,
          })),
        },
        functions: functions.map((f) => ({
          id: f.id,
          title: f.titleEn,
          startsAt: f.startUtc ? f.startUtc.toISOString() : '',
          endsAt: f.endUtc ? f.endUtc.toISOString() : null,
          venueName: f.venueName,
          venueAddress: f.venueAddress,
          dressCode: f.dressCodeEn,
          rsvpDeadlineUtc: f.rsvpDeadlineUtc,
        })),
        guestPass: activePass
          ? {
              passReference: activePass.passReference,
              allowedCount: activePass.allowedCount,
              checkedInCount: activePass.checkedInCount,
              status: activePass.status,
              passType: activePass.passType,
              qrSvg: passQrSvg,
            }
          : null,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

const handlePublicRsvpSubmit = async (
  req: import('express').Request,
  res: Response,
  next: import('express').NextFunction,
) => {
  try {
    const token = String(req.params.guestToken || '').trim();
    const group = await prisma.guestGroup.findFirst({
      where: { inviteToken: token, archivedAt: null },
      select: { id: true, tokenRevokedAt: true },
    });

    if (!group || group.tokenRevokedAt) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'INVITE_REVOKED_OR_INVALID', message: 'This personalized invitation link is no longer active.' },
      });
    }

    const updated = await submitGuestRsvp({
      guestGroupId: group.id,
      rsvpStatus: req.body?.rsvpStatus,
      confirmedPartySize: req.body?.confirmedPartySize,
      tentativePartySize: req.body?.tentativePartySize,
      rsvpMessage: req.body?.rsvpMessage,
      functionCounts: req.body?.functionCounts,
      members: req.body?.members,
      actorType: 'GUEST',
      note: 'Submitted via personalized guest link',
    });

    const activePass = updated?.checkInPasses?.[0] || null;
    const passQrSvg = activePass ? await generateCouponQrSvg(activePass.qrPayloadSigned) : null;

    res.json({
      ok: true,
      data: {
        rsvpStatus: updated?.rsvpStatus,
        confirmedPartySize: updated?.confirmedPartySize,
        tentativePartySize: updated?.tentativePartySize,
        functionAttendances: updated?.functionAttendances || [],
        guestPass: activePass
          ? {
              passReference: activePass.passReference,
              allowedCount: activePass.allowedCount,
              checkedInCount: activePass.checkedInCount,
              status: activePass.status,
              passType: activePass.passType,
              qrSvg: passQrSvg,
            }
          : null,
      },
      error: null,
    });
  } catch (err) {
    if (sendServiceError(res, err)) return;
    next(err);
  }
};

publicGuestRsvpRouter.post('/:guestToken', publicRsvpLimiter, handlePublicRsvpSubmit);
publicGuestRsvpRouter.patch('/:guestToken', publicRsvpLimiter, handlePublicRsvpSubmit);
