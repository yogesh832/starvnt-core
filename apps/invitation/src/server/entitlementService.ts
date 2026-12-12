import { prisma } from './db.ts';

export interface WorkspaceEntitlementState {
  serviceCategoryKey: string;
  workspaceKey: string;
  label: string;
  description: string;
  unlocked: boolean;
  bookingId: string | null;
  grantedAt: string | null;
  policyNote: string;
}

/**
 * Idempotent Booking-Based Entitlement Grant:
 * - Payment != Booking != Entitlement.
 * - Called when a Booking enters CONFIRMED (or IN_PROGRESS).
 * - Unlocks the corresponding host-vendor coordination workspace without touching free guest invitations/RSVP.
 */
export async function grantEntitlementForBooking(bookingId: string): Promise<{ granted: boolean; workspaceKey: string | null }> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { service: true },
  });
  if (!booking || !['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(booking.status)) {
    return { granted: false, workspaceKey: null };
  }

  const rule = await prisma.entitlementRule.findFirst({
    where: {
      isActive: true,
      OR: [{ serviceCategoryKey: booking.service.categoryKey }, { workspaceKey: booking.service.workspaceKey }],
    },
  });

  const workspaceKey = rule?.workspaceKey || booking.service.workspaceKey || `workspace:vendor_${booking.service.categoryKey}`;
  const idempotencyKey = `booking:${booking.id}:${workspaceKey}`;

  await prisma.entitlement.upsert({
    where: { idempotencyKey },
    create: {
      eventId: booking.eventId,
      userId: booking.hostUserId,
      bookingId: booking.id,
      workspaceKey,
      status: 'ACTIVE',
      idempotencyKey,
    },
    update: {
      status: 'ACTIVE',
      revokedAt: null,
      revokeReason: '',
    },
  });

  await prisma.accessLog.create({
    data: {
      eventId: booking.eventId,
      userId: booking.hostUserId,
      resourceKey: workspaceKey,
      decision: 'ALLOW',
      reason: `ENTITLEMENT_GRANTED_VIA_BOOKING:${booking.id}`,
    },
  });

  return { granted: true, workspaceKey };
}

/**
 * Scoped Revocation:
 * - Cancelling or refunding a booking revokes ONLY entitlements granted by that booking.
 * - Public event pages, multilingual publishing, and guest RSVPs remain strictly unaffected.
 */
export async function revokeEntitlementsForBooking(bookingId: string, reason: string): Promise<number> {
  const active = await prisma.entitlement.findMany({
    where: { bookingId, status: 'ACTIVE' },
  });
  if (active.length === 0) return 0;

  await prisma.entitlement.updateMany({
    where: { bookingId, status: 'ACTIVE' },
    data: {
      status: 'REVOKED',
      revokedAt: new Date(),
      revokeReason: reason.slice(0, 240),
    },
  });

  for (const ent of active) {
    await prisma.accessLog.create({
      data: {
        eventId: ent.eventId,
        userId: ent.userId,
        resourceKey: ent.workspaceKey,
        decision: 'DENY',
        reason: `ENTITLEMENT_REVOKED:${reason.slice(0, 120)}`,
      },
    });
  }

  return active.length;
}

/**
 * Server-Side Workspace Entitlement Check (Audited in AccessLog).
 */
export async function checkWorkspaceEntitlement(params: {
  eventId: string;
  userId: string;
  userRole: string;
  workspaceKey: string;
}): Promise<{ allowed: boolean; reason: string }> {
  if (params.userRole === 'SUPER_ADMIN') {
    await prisma.accessLog.create({
      data: {
        eventId: params.eventId,
        userId: params.userId,
        resourceKey: params.workspaceKey,
        decision: 'ALLOW',
        reason: 'SUPER_ADMIN_OVERRIDE',
      },
    });
    return { allowed: true, reason: 'Super Admin access' };
  }

  // Public invitations & RSVP remain unlocked by policy
  if (params.workspaceKey === 'workspace:invitations_rsvp') {
    return { allowed: true, reason: 'Invitations and RSVP stay unlocked without paid booking' };
  }

  const activeEntitlement = await prisma.entitlement.findFirst({
    where: {
      eventId: params.eventId,
      workspaceKey: params.workspaceKey,
      status: 'ACTIVE',
    },
  });

  if (activeEntitlement) {
    // Allow event owner or confirmed vendor partner assigned to that booking
    const event = await prisma.event.findUnique({ where: { id: params.eventId }, select: { ownerId: true } });
    const vendorBooking = activeEntitlement.bookingId
      ? await prisma.booking.findFirst({
          where: { id: activeEntitlement.bookingId, vendor: { userId: params.userId } },
        })
      : null;

    if (event?.ownerId === params.userId || vendorBooking) {
      await prisma.accessLog.create({
        data: {
          eventId: params.eventId,
          userId: params.userId,
          resourceKey: params.workspaceKey,
          decision: 'ALLOW',
          reason: `ACTIVE_ENTITLEMENT:${activeEntitlement.id}`,
        },
      });
      return { allowed: true, reason: 'Unlocked by confirmed service booking' };
    }
  }

  await prisma.accessLog.create({
    data: {
      eventId: params.eventId,
      userId: params.userId,
      resourceKey: params.workspaceKey,
      decision: 'DENY',
      reason: 'CONFIRMED_BOOKING_REQUIRED',
    },
  });

  return {
    allowed: false,
    reason: 'This coordination workspace unlocks automatically when a matching service booking is confirmed.',
  };
}

/**
 * Full Event Entitlement Matrix for Host Studio UI & API consumers.
 */
export async function getEventEntitlementSummary(eventId: string): Promise<{
  invitationsAndRsvpUnlocked: true;
  policySummary: string;
  workspaces: WorkspaceEntitlementState[];
  recentAccessLogs: Array<{ id: string; resourceKey: string; decision: string; reason: string; createdAt: string }>;
}> {
  const [rules, activeEntitlements, logs] = await Promise.all([
    prisma.entitlementRule.findMany({ where: { isActive: true }, orderBy: { serviceCategoryKey: 'asc' } }),
    prisma.entitlement.findMany({ where: { eventId, status: 'ACTIVE' } }),
    prisma.accessLog.findMany({ where: { eventId }, orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);

  const byKey = new Map(activeEntitlements.map((e) => [e.workspaceKey, e]));

  return {
    invitationsAndRsvpUnlocked: true,
    policySummary: 'Invitations, multilingual publishing, and guest RSVPs stay free; vendor coordination workspaces unlock automatically on confirmed booking.',
    workspaces: rules.map((r) => {
      const grant = byKey.get(r.workspaceKey);
      return {
        serviceCategoryKey: r.serviceCategoryKey,
        workspaceKey: r.workspaceKey,
        label: r.label,
        description: r.description,
        unlocked: Boolean(grant || !r.requiresConfirmedBooking),
        bookingId: grant?.bookingId || null,
        grantedAt: grant ? grant.grantedAt.toISOString() : null,
        policyNote: grant
          ? 'Unlocked via confirmed service booking'
          : 'Requires a confirmed booking in this service category',
      };
    }),
    recentAccessLogs: logs.map((l) => ({
      id: l.id,
      resourceKey: l.resourceKey,
      decision: l.decision,
      reason: l.reason,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}
