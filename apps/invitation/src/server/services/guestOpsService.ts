import { GoogleGenAI } from '@google/genai';
import { prisma } from '../db.ts';
import { DEFAULT_AURA_MODEL } from '../auraAiService.ts';
import {
  generateGuestPassReference,
  hashCouponCode,
  signGuestPassQrPayload,
  verifyGuestPassQrPayload,
} from '../rewardsCrypto.ts';
import { safeJsonParse } from '../validationService.ts';
import { computeCateringIntelligence, computeEventRsvpSummary } from './rsvpService.ts';

// ============================================================================
// 1. SMART SEATING STUDIO & AURA+ DETERMINISTIC SEATING OPTIMIZER
// ============================================================================

export interface ProposedSeatPlacement {
  tableId: string;
  tableName: string;
  zoneName: string;
  seatNumber: number;
  guestGroupId: string;
  guestGroupName: string;
  guestMemberId: string | null;
  guestDisplayName: string;
  reason: string;
}

export async function assignGuestSeat(params: {
  eventId: string;
  tableId: string;
  guestGroupId: string;
  guestMemberId?: string | null;
  seatNumber: number;
  scheduleItemId?: string | null;
  provisionalLabel?: string;
  isLocked?: boolean;
}) {
  const seatNum = Math.floor(Number(params.seatNumber));
  if (!Number.isInteger(seatNum) || seatNum < 1) {
    throw Object.assign(new Error('Seat number must be a positive integer.'), {
      statusCode: 400,
      code: 'INVALID_SEAT_NUMBER',
    });
  }

  const [table, group] = await Promise.all([
    prisma.seatingTable.findFirst({
      where: { id: params.tableId, eventId: params.eventId },
      include: { assignments: true },
    }),
    prisma.guestGroup.findFirst({
      where: { id: params.guestGroupId, eventId: params.eventId, archivedAt: null },
      include: { members: true },
    }),
  ]);

  if (!table) {
    throw Object.assign(new Error('Seating table not found for this event.'), {
      statusCode: 404,
      code: 'TABLE_NOT_FOUND',
    });
  }
  if (!group) {
    throw Object.assign(new Error('Guest party not found for this event.'), {
      statusCode: 404,
      code: 'GUEST_NOT_FOUND',
    });
  }
  if (seatNum > table.capacity) {
    throw Object.assign(
      new Error(`Seat #${seatNum} exceeds ${table.tableName} capacity (${table.capacity}).`),
      { statusCode: 400, code: 'TABLE_CAPACITY_EXCEEDED' },
    );
  }
  if (table.assignments.length >= table.capacity) {
    throw Object.assign(new Error(`${table.tableName} is already at full capacity (${table.capacity}).`), {
      statusCode: 409,
      code: 'TABLE_FULL',
    });
  }

  const occupied = table.assignments.find((a) => a.seatNumber === seatNum);
  if (occupied) {
    throw Object.assign(new Error(`Seat #${seatNum} at ${table.tableName} is already occupied.`), {
      statusCode: 409,
      code: 'SEAT_OCCUPIED',
    });
  }

  if (params.guestMemberId) {
    const memberExists = group.members.some((m) => m.id === params.guestMemberId);
    if (!memberExists) {
      throw Object.assign(new Error('Guest member does not belong to the selected party.'), {
        statusCode: 400,
        code: 'INVALID_MEMBER',
      });
    }
    const alreadySeated = await prisma.seatAssignment.findFirst({
      where: {
        eventId: params.eventId,
        scheduleItemId: params.scheduleItemId ?? table.scheduleItemId ?? null,
        guestMemberId: params.guestMemberId,
      },
    });
    if (alreadySeated) {
      throw Object.assign(new Error('This guest is already assigned to a seat for this function.'), {
        statusCode: 409,
        code: 'DUPLICATE_SEAT_ASSIGNMENT',
      });
    }
  }

  return prisma.seatAssignment.create({
    data: {
      eventId: params.eventId,
      scheduleItemId: params.scheduleItemId ?? table.scheduleItemId ?? null,
      tableId: table.id,
      guestGroupId: group.id,
      guestMemberId: params.guestMemberId ?? null,
      seatNumber: seatNum,
      provisionalLabel: String(params.provisionalLabel || group.displayName).trim().slice(0, 120),
      isLocked: Boolean(params.isLocked),
    },
    include: {
      table: true,
      guestGroup: { select: { id: true, displayName: true, vipTier: true, guestCategory: true } },
      guestMember: { select: { id: true, displayName: true, foodPreference: true } },
    },
  });
}

/**
 * Deterministic Seating Optimizer (Preview Only — Never auto-mutates DB).
 * Preserves locked tables & locked assignments, places VIPs/Elders into VIP/accessible tables,
 * and keeps families together by category.
 */
export async function generateDeterministicSeatingProposal(eventId: string, scheduleItemId?: string | null) {
  const [tables, groups, existingAssignments] = await Promise.all([
    prisma.seatingTable.findMany({
      where: {
        eventId,
        ...(scheduleItemId ? { scheduleItemId } : {}),
        status: 'ACTIVE',
      },
      include: { assignments: true },
      orderBy: [{ isVipReserved: 'desc' }, { tableName: 'asc' }],
    }),
    prisma.guestGroup.findMany({
      where: { eventId, archivedAt: null, rsvpStatus: 'ATTENDING', confirmedPartySize: { gt: 0 } },
      include: { members: true },
      orderBy: [{ vipTier: 'desc' }, { guestCategory: 'asc' }, { confirmedPartySize: 'desc' }],
    }),
    prisma.seatAssignment.findMany({
      where: {
        eventId,
        ...(scheduleItemId ? { scheduleItemId } : {}),
      },
    }),
  ]);

  // Track occupied seats on every table (existing assignments are preserved; locked tables cannot be modified)
  const tableState = tables.map((t) => {
    const takenSeats = new Set(t.assignments.map((a) => a.seatNumber));
    const freeSeats: number[] = [];
    for (let s = 1; s <= t.capacity; s++) {
      if (!takenSeats.has(s)) freeSeats.push(s);
    }
    return {
      table: t,
      freeSeats,
      assignedCategories: new Set<string>(),
    };
  });

  // Count how many seats each group already has assigned
  const seatedCountByGroup = new Map<string, number>();
  for (const a of existingAssignments) {
    seatedCountByGroup.set(a.guestGroupId, (seatedCountByGroup.get(a.guestGroupId) || 0) + 1);
  }

  // Sort groups: VIP/VVIP/CHIEF_GUEST/ELDER first, then by category and descending size
  const priorityWeight = (vipTier: string) => {
    if (vipTier === 'CHIEF_GUEST' || vipTier === 'VVIP') return 4;
    if (vipTier === 'VIP' || vipTier === 'SPECIAL_GUEST') return 3;
    if (vipTier === 'ELDER' || vipTier === 'INTERNATIONAL') return 2;
    return 1;
  };

  const sortedGroups = [...groups].sort((a, b) => {
    const pw = priorityWeight(b.vipTier) - priorityWeight(a.vipTier);
    if (pw !== 0) return pw;
    if (a.guestCategory !== b.guestCategory) return a.guestCategory.localeCompare(b.guestCategory);
    return b.confirmedPartySize - a.confirmedPartySize;
  });

  const proposals: ProposedSeatPlacement[] = [];
  const unseatedGroups: Array<{ guestGroupId: string; displayName: string; remainingSeatsNeeded: number; reason: string }> = [];

  for (const g of sortedGroups) {
    const alreadySeated = seatedCountByGroup.get(g.id) || 0;
    const seatsNeeded = Math.max(0, g.confirmedPartySize - alreadySeated);
    if (seatsNeeded === 0) continue;

    const isVip = priorityWeight(g.vipTier) >= 2;
    const unlockedTables = tableState.filter((ts) => !ts.table.isLocked && ts.freeSeats.length > 0);

    // Prefer table that fits the entire party together, matching VIP/category affinity
    const pickBestTable = (minSeats: number) => {
      const candidates = unlockedTables.filter((ts) => ts.freeSeats.length >= minSeats);
      if (candidates.length === 0) return null;
      candidates.sort((a, b) => {
        const aVipMatch = isVip ? (a.table.isVipReserved ? 2 : 0) : a.table.isVipReserved ? -1 : 1;
        const bVipMatch = isVip ? (b.table.isVipReserved ? 2 : 0) : b.table.isVipReserved ? -1 : 1;
        if (bVipMatch !== aVipMatch) return bVipMatch - aVipMatch;

        const aCatMatch = a.assignedCategories.has(g.guestCategory) ? 1 : 0;
        const bCatMatch = b.assignedCategories.has(g.guestCategory) ? 1 : 0;
        if (bCatMatch !== aCatMatch) return bCatMatch - aCatMatch;

        // Best-fit remaining seats to minimize wasted gaps
        return a.freeSeats.length - b.freeSeats.length;
      });
      return candidates[0];
    };

    const membersToSeat = g.members.filter((m) => m.attendanceStatus === 'ATTENDING');
    let placed = 0;

    const wholeFit = pickBestTable(seatsNeeded);
    if (wholeFit) {
      wholeFit.assignedCategories.add(g.guestCategory);
      for (let i = 0; i < seatsNeeded; i++) {
        const seatNumber = wholeFit.freeSeats.shift()!;
        const member = membersToSeat[alreadySeated + i] || null;
        proposals.push({
          tableId: wholeFit.table.id,
          tableName: wholeFit.table.tableName,
          zoneName: wholeFit.table.zoneName,
          seatNumber,
          guestGroupId: g.id,
          guestGroupName: g.displayName,
          guestMemberId: member?.id || null,
          guestDisplayName: member?.displayName || `${g.displayName} (Seat ${alreadySeated + i + 1})`,
          reason: isVip
            ? `VIP / Priority seating (${g.vipTier}) kept together`
            : `Family/party (${g.guestCategory}) kept together`,
        });
        placed += 1;
      }
    } else {
      // Split across available unlocked tables if no single table fits the entire party
      for (const ts of unlockedTables) {
        while (placed < seatsNeeded && ts.freeSeats.length > 0) {
          const seatNumber = ts.freeSeats.shift()!;
          ts.assignedCategories.add(g.guestCategory);
          const member = membersToSeat[alreadySeated + placed] || null;
          proposals.push({
            tableId: ts.table.id,
            tableName: ts.table.tableName,
            zoneName: ts.table.zoneName,
            seatNumber,
            guestGroupId: g.id,
            guestGroupName: g.displayName,
            guestMemberId: member?.id || null,
            guestDisplayName: member?.displayName || `${g.displayName} (Seat ${alreadySeated + placed + 1})`,
            reason: `Allocated across available seats (${g.guestCategory})`,
          });
          placed += 1;
        }
      }
    }

    if (placed < seatsNeeded) {
      unseatedGroups.push({
        guestGroupId: g.id,
        displayName: g.displayName,
        remainingSeatsNeeded: seatsNeeded - placed,
        reason: 'Insufficient unlocked table capacity remaining.',
      });
    }
  }

  return {
    proposalCount: proposals.length,
    proposals,
    unseatedGroups,
    lockedTablesPreserved: tables.filter((t) => t.isLocked).length,
    requiresHostApproval: true,
  };
}

export async function applySeatingProposal(
  eventId: string,
  placements: Array<{
    tableId: string;
    seatNumber: number;
    guestGroupId: string;
    guestMemberId?: string | null;
    provisionalLabel?: string;
  }>,
  scheduleItemId?: string | null,
) {
  if (!Array.isArray(placements) || placements.length === 0) {
    throw Object.assign(new Error('No seating placements provided to apply.'), {
      statusCode: 400,
      code: 'EMPTY_PROPOSAL',
    });
  }

  return prisma.$transaction(async (tx) => {
    const tables = await tx.seatingTable.findMany({
      where: { eventId },
      include: { assignments: true },
    });
    const tableMap = new Map(tables.map((t) => [t.id, t]));
    const groups = await tx.guestGroup.findMany({
      where: { eventId, archivedAt: null },
      select: { id: true, displayName: true },
    });
    const groupMap = new Map(groups.map((g) => [g.id, g]));

    const created = [];
    for (const item of placements) {
      const table = tableMap.get(item.tableId);
      if (!table) {
        throw Object.assign(new Error('Proposed table does not belong to this event.'), {
          statusCode: 400,
          code: 'INVALID_TABLE',
        });
      }
      if (table.isLocked) {
        throw Object.assign(new Error(`Table "${table.tableName}" is locked and cannot be modified by AI proposal.`), {
          statusCode: 409,
          code: 'TABLE_LOCKED',
        });
      }
      const group = groupMap.get(item.guestGroupId);
      if (!group) {
        throw Object.assign(new Error('Proposed guest group does not belong to this event.'), {
          statusCode: 400,
          code: 'INVALID_GUEST',
        });
      }
      if (!Number.isInteger(item.seatNumber) || item.seatNumber < 1 || item.seatNumber > table.capacity) {
        throw Object.assign(new Error(`Seat #${item.seatNumber} is out of bounds for ${table.tableName}.`), {
          statusCode: 400,
          code: 'INVALID_SEAT',
        });
      }

      const row = await tx.seatAssignment.create({
        data: {
          eventId,
          scheduleItemId: scheduleItemId ?? table.scheduleItemId ?? null,
          tableId: table.id,
          guestGroupId: group.id,
          guestMemberId: item.guestMemberId ?? null,
          seatNumber: item.seatNumber,
          provisionalLabel: (item.provisionalLabel || group.displayName).slice(0, 120),
        },
      });
      created.push(row);
    }

    return created;
  });
}

// ============================================================================
// 2. STAY INTELLIGENCE — ACCOMMODATION OVERLAP & CAPACITY GUARD
// ============================================================================

export async function createRoomAllocationSafe(params: {
  eventId: string;
  roomId: string;
  guestGroupId: string;
  occupantCount: number;
  checkInDate: string; // YYYY-MM-DD
  checkOutDate: string; // YYYY-MM-DD
  status?: string;
  notes?: string;
}) {
  const { eventId, roomId, guestGroupId, checkInDate, checkOutDate } = params;
  const occupants = Math.floor(Number(params.occupantCount));
  if (!Number.isInteger(occupants) || occupants < 1) {
    throw Object.assign(new Error('Occupant count must be at least 1.'), {
      statusCode: 400,
      code: 'INVALID_OCCUPANTS',
    });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkInDate) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOutDate)) {
    throw Object.assign(new Error('Check-in and check-out dates must use YYYY-MM-DD format.'), {
      statusCode: 400,
      code: 'INVALID_DATES',
    });
  }
  if (checkInDate >= checkOutDate) {
    throw Object.assign(new Error('Check-out date must be strictly after check-in date.'), {
      statusCode: 400,
      code: 'INVALID_DATE_RANGE',
    });
  }

  const [room, group] = await Promise.all([
    prisma.accommodationRoom.findFirst({
      where: { id: roomId, property: { eventId } },
      include: { property: true, allocations: { where: { status: { notIn: ['CANCELLED', 'CHECKED_OUT'] } } } },
    }),
    prisma.guestGroup.findFirst({
      where: { id: guestGroupId, eventId, archivedAt: null },
    }),
  ]);

  if (!room) {
    throw Object.assign(new Error('Accommodation room not found for this event.'), {
      statusCode: 404,
      code: 'ROOM_NOT_FOUND',
    });
  }
  if (!group) {
    throw Object.assign(new Error('Guest party not found for this event.'), {
      statusCode: 404,
      code: 'GUEST_NOT_FOUND',
    });
  }
  if (occupants > room.capacity) {
    throw Object.assign(
      new Error(`Occupant count (${occupants}) exceeds room ${room.roomReference} capacity (${room.capacity}).`),
      { statusCode: 400, code: 'ROOM_CAPACITY_EXCEEDED' },
    );
  }

  // Overlap rule: existing.checkInDate < newCheckOut && existing.checkOutDate > newCheckIn
  const overlapping = room.allocations.find(
    (a) => a.checkInDate < checkOutDate && a.checkOutDate > checkInDate,
  );
  if (overlapping) {
    throw Object.assign(
      new Error(
        `Room ${room.roomReference} is already allocated between ${overlapping.checkInDate} and ${overlapping.checkOutDate}.`,
      ),
      { statusCode: 409, code: 'ROOM_DATE_OVERLAP' },
    );
  }

  const allowedStatuses = new Set(['REQUESTED', 'PROPOSED', 'RESERVED', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED']);
  const status = params.status && allowedStatuses.has(params.status.toUpperCase())
    ? params.status.toUpperCase()
    : 'RESERVED';

  return prisma.roomAllocation.create({
    data: {
      roomId: room.id,
      guestGroupId: group.id,
      occupantCount: occupants,
      checkInDate,
      checkOutDate,
      status,
      notes: String(params.notes || '').trim().slice(0, 300),
    },
    include: {
      room: { include: { property: true } },
      guestGroup: { select: { id: true, displayName: true, vipTier: true } },
    },
  });
}

// ============================================================================
// 3. MOBILITY INTELLIGENCE — VEHICLE & DRIVER OVERLAP + CAPACITY GUARD
// ============================================================================

export async function createTransportTripSafe(params: {
  eventId: string;
  guestGroupId: string;
  tripType: string;
  passengerCount: number;
  pickupLocation: string;
  dropLocation: string;
  pickupDateTime: Date;
  estimatedEndAt: Date;
  flightOrTrainRef?: string;
  luggageNotes?: string;
  accessibilityNotes?: string;
  vehicleId?: string | null;
  driverId?: string | null;
}) {
  const passengers = Math.floor(Number(params.passengerCount));
  if (!Number.isInteger(passengers) || passengers < 1) {
    throw Object.assign(new Error('Passenger count must be a positive whole number.'), {
      statusCode: 400,
      code: 'INVALID_PASSENGERS',
    });
  }
  if (Number.isNaN(params.pickupDateTime.getTime()) || Number.isNaN(params.estimatedEndAt.getTime())) {
    throw Object.assign(new Error('Valid pickup and estimated end timestamps are required.'), {
      statusCode: 400,
      code: 'INVALID_TIMESTAMPS',
    });
  }
  if (params.pickupDateTime >= params.estimatedEndAt) {
    throw Object.assign(new Error('Estimated trip end time must be after pickup time.'), {
      statusCode: 400,
      code: 'INVALID_TIME_RANGE',
    });
  }

  const group = await prisma.guestGroup.findFirst({
    where: { id: params.guestGroupId, eventId: params.eventId, archivedAt: null },
  });
  if (!group) {
    throw Object.assign(new Error('Guest party not found for this event.'), {
      statusCode: 404,
      code: 'GUEST_NOT_FOUND',
    });
  }

  if (params.vehicleId) {
    const vehicle = await prisma.transportVehicle.findFirst({
      where: { id: params.vehicleId, eventId: params.eventId },
    });
    if (!vehicle) {
      throw Object.assign(new Error('Selected vehicle not found for this event.'), {
        statusCode: 404,
        code: 'VEHICLE_NOT_FOUND',
      });
    }
    if (passengers > vehicle.passengerCapacity) {
      throw Object.assign(
        new Error(
          `Passenger count (${passengers}) exceeds ${vehicle.registrationReference} capacity (${vehicle.passengerCapacity}).`,
        ),
        { statusCode: 400, code: 'VEHICLE_CAPACITY_EXCEEDED' },
      );
    }

    const vehicleConflict = await prisma.transportRequest.findFirst({
      where: {
        eventId: params.eventId,
        vehicleId: vehicle.id,
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
        pickupDateTime: { lt: params.estimatedEndAt },
        estimatedEndAt: { gt: params.pickupDateTime },
      },
    });
    if (vehicleConflict) {
      throw Object.assign(
        new Error(`Vehicle ${vehicle.registrationReference} has an overlapping trip during this time window.`),
        { statusCode: 409, code: 'VEHICLE_TIME_OVERLAP' },
      );
    }
  }

  if (params.driverId) {
    const driver = await prisma.transportDriver.findFirst({
      where: { id: params.driverId, eventId: params.eventId },
    });
    if (!driver) {
      throw Object.assign(new Error('Selected driver not found for this event.'), {
        statusCode: 404,
        code: 'DRIVER_NOT_FOUND',
      });
    }
    const driverConflict = await prisma.transportRequest.findFirst({
      where: {
        eventId: params.eventId,
        driverId: driver.id,
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
        pickupDateTime: { lt: params.estimatedEndAt },
        estimatedEndAt: { gt: params.pickupDateTime },
      },
    });
    if (driverConflict) {
      throw Object.assign(
        new Error(`Driver ${driver.displayName} is already assigned to an overlapping trip.`),
        { statusCode: 409, code: 'DRIVER_TIME_OVERLAP' },
      );
    }
  }

  return prisma.transportRequest.create({
    data: {
      eventId: params.eventId,
      guestGroupId: group.id,
      tripType: params.tripType || 'AIRPORT_PICKUP',
      passengerCount: passengers,
      pickupLocation: params.pickupLocation.trim().slice(0, 200),
      dropLocation: params.dropLocation.trim().slice(0, 200),
      pickupDateTime: params.pickupDateTime,
      estimatedEndAt: params.estimatedEndAt,
      flightOrTrainRef: String(params.flightOrTrainRef || '').trim().slice(0, 80),
      luggageNotes: String(params.luggageNotes || '').trim().slice(0, 200),
      accessibilityNotes: String(params.accessibilityNotes || '').trim().slice(0, 200),
      vehicleId: params.vehicleId || null,
      driverId: params.driverId || null,
      status: params.driverId ? 'DRIVER_ASSIGNED' : params.vehicleId ? 'SCHEDULED' : 'REQUESTED',
    },
    include: {
      guestGroup: { select: { id: true, displayName: true, vipTier: true } },
      vehicle: true,
      driver: true,
    },
  });
}

// ============================================================================
// 4. DIGITAL GUESTPASS & PARTIAL GROUP QR CHECK-IN
// ============================================================================

export async function ensureGuestPassForGroup(eventId: string, guestGroupId: string) {
  const group = await prisma.guestGroup.findFirst({
    where: { id: guestGroupId, eventId, archivedAt: null },
    include: { checkInPasses: { where: { status: { not: 'REVOKED' } }, orderBy: { issuedAt: 'desc' }, take: 1 } },
  });
  if (!group) {
    throw Object.assign(new Error('Guest party not found for this event.'), {
      statusCode: 404,
      code: 'GUEST_NOT_FOUND',
    });
  }

  const allowed = Math.max(1, group.confirmedPartySize || group.maxAllowedGuests);
  if (group.checkInPasses[0]) {
    return group.checkInPasses[0];
  }

  const passRef = generateGuestPassReference();
  const { qrPayloadSigned, tokenHash } = signGuestPassQrPayload({ eventId, passReference: passRef });
  return prisma.guestCheckInPass.create({
    data: {
      eventId,
      guestGroupId: group.id,
      passReference: passRef,
      tokenHash,
      qrPayloadSigned,
      passType: group.vipTier !== 'NONE' ? 'VIP' : allowed > 1 ? 'GROUP' : 'INDIVIDUAL',
      allowedCount: allowed,
      checkedInCount: 0,
      status: 'ACTIVE',
    },
  });
}

export async function processGuestPassCheckIn(params: {
  eventId: string;
  qrOrReference: string;
  arrivedCount: number;
  scheduleItemId?: string | null;
  checkedInById?: string | null;
  method?: 'QR_SCAN' | 'MANUAL' | 'CORRECTION';
  notes?: string;
}) {
  const arrived = Math.floor(Number(params.arrivedCount));
  if (!Number.isInteger(arrived) || arrived < 1) {
    throw Object.assign(new Error('Arrived guest count must be a positive whole number.'), {
      statusCode: 400,
      code: 'INVALID_ARRIVAL_COUNT',
    });
  }

  const raw = String(params.qrOrReference || '').trim();
  if (!raw) {
    throw Object.assign(new Error('Pass QR payload or reference is required.'), {
      statusCode: 400,
      code: 'MISSING_PASS',
    });
  }

  let lookupRef = raw.toUpperCase();
  if (raw.startsWith('SVGP1|')) {
    const verified = verifyGuestPassQrPayload(raw);
    if (!verified.valid || !verified.passReference || !verified.eventId) {
      throw Object.assign(new Error('Invalid or tampered GuestPass QR signature.'), {
        statusCode: 400,
        code: 'INVALID_QR_SIGNATURE',
      });
    }
    if (verified.eventId !== params.eventId) {
      throw Object.assign(new Error('This GuestPass belongs to a different event and cannot be checked in here.'), {
        statusCode: 403,
        code: 'CROSS_EVENT_PASS',
      });
    }
    lookupRef = verified.passReference;
  }

  return prisma.$transaction(async (tx) => {
    const pass = await tx.guestCheckInPass.findFirst({
      where: {
        eventId: params.eventId,
        passReference: lookupRef,
      },
      include: {
        guestGroup: { select: { id: true, displayName: true, vipTier: true, guestCategory: true } },
      },
    });

    if (!pass) {
      throw Object.assign(new Error('GuestPass not found for this event.'), {
        statusCode: 404,
        code: 'PASS_NOT_FOUND',
      });
    }

    if (pass.status === 'REVOKED') {
      throw Object.assign(new Error('This GuestPass has been revoked and cannot be used for entry.'), {
        statusCode: 409,
        code: 'PASS_REVOKED',
      });
    }

    const remaining = pass.allowedCount - pass.checkedInCount;
    if (remaining <= 0) {
      throw Object.assign(
        new Error(`All ${pass.allowedCount} guest(s) on pass ${pass.passReference} are already checked in.`),
        { statusCode: 409, code: 'ALREADY_FULLY_CHECKED_IN' },
      );
    }

    if (arrived > remaining) {
      throw Object.assign(
        new Error(
          `Cannot check in ${arrived} guest(s): only ${remaining} of ${pass.allowedCount} remaining on pass ${pass.passReference}.`,
        ),
        { statusCode: 409, code: 'OVER_CAPACITY_CHECKIN' },
      );
    }

    const nextCheckedIn = pass.checkedInCount + arrived;
    const nextStatus = nextCheckedIn >= pass.allowedCount ? 'COMPLETED' : 'PARTIAL';

    // Concurrency-safe update matching prior checkedInCount
    const updatedRes = await tx.guestCheckInPass.updateMany({
      where: {
        id: pass.id,
        checkedInCount: pass.checkedInCount,
        status: { not: 'REVOKED' },
      },
      data: {
        checkedInCount: nextCheckedIn,
        status: nextStatus,
      },
    });

    if (updatedRes.count === 0) {
      throw Object.assign(new Error('Concurrent check-in detected. Please refresh and verify remaining count.'), {
        statusCode: 409,
        code: 'CONCURRENT_CHECKIN',
      });
    }

    if (params.scheduleItemId) {
      await tx.functionAttendance.updateMany({
        where: {
          eventId: params.eventId,
          guestGroupId: pass.guestGroupId,
          scheduleItemId: params.scheduleItemId,
        },
        data: {
          checkedInCount: { increment: arrived },
        },
      });
    }

    const log = await tx.guestCheckInLog.create({
      data: {
        passId: pass.id,
        eventId: params.eventId,
        scheduleItemId: params.scheduleItemId || null,
        arrivedCount: arrived,
        checkedInById: params.checkedInById || null,
        method: params.method || 'QR_SCAN',
        notes: String(params.notes || '').trim().slice(0, 240),
      },
    });

    const refreshed = await tx.guestCheckInPass.findUnique({
      where: { id: pass.id },
      include: {
        guestGroup: { select: { id: true, displayName: true, vipTier: true, guestCategory: true } },
      },
    });

    return {
      pass: refreshed!,
      log,
      remainingAfter: Math.max(0, refreshed!.allowedCount - refreshed!.checkedInCount),
    };
  });
}

// ============================================================================
// 5. SMART BUDGET & EXPENSE INTELLIGENCE (INTEGER PAISE + DEDUPLICATION)
// ============================================================================

export async function linkCateringSessionToBudget(eventId: string, mealSessionId: string) {
  const catering = await computeCateringIntelligence(eventId);
  const session = catering.sessions.find((s) => s.id === mealSessionId);
  if (!session) {
    throw Object.assign(new Error('Meal session not found for this event.'), {
      statusCode: 404,
      code: 'MEAL_SESSION_NOT_FOUND',
    });
  }

  const linkedSourceKey = `catering:${session.id}`;
  return prisma.budgetExpense.upsert({
    where: {
      eventId_linkedSourceKey: {
        eventId,
        linkedSourceKey,
      },
    },
    create: {
      eventId,
      scheduleItemId: session.scheduleItemId,
      category: 'CATERING',
      description: `${session.title} (${session.recommendedPlates} plates incl. ${session.bufferPercentage}% buffer)`,
      quantity: session.recommendedPlates,
      unitCostMinor: session.perPlateCostMinor,
      estimatedMinor: session.estimatedCostMinor,
      status: 'ESTIMATED',
      linkedSourceKey,
    },
    update: {
      description: `${session.title} (${session.recommendedPlates} plates incl. ${session.bufferPercentage}% buffer)`,
      quantity: session.recommendedPlates,
      unitCostMinor: session.perPlateCostMinor,
      estimatedMinor: session.estimatedCostMinor,
    },
  });
}

export async function computeEventBudgetSummary(eventId: string, whatIfGuestDelta = 0) {
  const [expenses, catering] = await Promise.all([
    prisma.budgetExpense.findMany({
      where: { eventId, status: { not: 'CANCELLED' } },
      orderBy: [{ category: 'asc' }, { createdAt: 'desc' }],
    }),
    computeCateringIntelligence(eventId),
  ]);

  let totalEstimatedMinor = 0;
  let totalApprovedMinor = 0;
  let totalCommittedMinor = 0;
  let totalActualMinor = 0;
  let totalPaidMinor = 0;

  const byCategory: Record<
    string,
    { estimatedMinor: number; committedMinor: number; actualMinor: number; paidMinor: number; count: number }
  > = {};

  for (const e of expenses) {
    totalEstimatedMinor += e.estimatedMinor;
    totalApprovedMinor += e.approvedMinor;
    totalCommittedMinor += e.committedMinor;
    totalActualMinor += e.actualMinor;
    totalPaidMinor += e.paidMinor;

    if (!byCategory[e.category]) {
      byCategory[e.category] = { estimatedMinor: 0, committedMinor: 0, actualMinor: 0, paidMinor: 0, count: 0 };
    }
    byCategory[e.category].estimatedMinor += e.estimatedMinor;
    byCategory[e.category].committedMinor += e.committedMinor;
    byCategory[e.category].actualMinor += e.actualMinor;
    byCategory[e.category].paidMinor += e.paidMinor;
    byCategory[e.category].count += 1;
  }

  const baselineExposure = totalActualMinor > 0 ? totalActualMinor : totalCommittedMinor > 0 ? totalCommittedMinor : totalEstimatedMinor;
  const totalOutstandingMinor = Math.max(0, baselineExposure - totalPaidMinor);
  const varianceMinor = totalActualMinor > 0 ? totalActualMinor - totalEstimatedMinor : 0;

  // What-if guest delta simulator across active catering sessions
  const delta = Math.trunc(Number(whatIfGuestDelta) || 0);
  let whatIfCateringDeltaMinor = 0;
  if (delta !== 0) {
    for (const s of catering.sessions) {
      const adjustedGuests = Math.max(0, s.confirmedGuests + delta);
      const base = adjustedGuests + s.staffMealCount + s.vendorMealCount;
      const adjPlates = Math.ceil(base * (1 + s.bufferPercentage / 100));
      const plateDiff = adjPlates - s.recommendedPlates;
      whatIfCateringDeltaMinor += plateDiff * (s.perPlateCostMinor || 0);
    }
  }

  return {
    currency: 'INR',
    totalEstimatedMinor,
    totalApprovedMinor,
    totalCommittedMinor,
    totalActualMinor,
    totalPaidMinor,
    totalOutstandingMinor,
    varianceMinor,
    byCategory,
    expenses,
    whatIfScenario: {
      guestDelta: delta,
      cateringImpactMinor: whatIfCateringDeltaMinor,
      projectedTotalEstimatedMinor: Math.max(0, totalEstimatedMinor + whatIfCateringDeltaMinor),
    },
  };
}

// ============================================================================
// 6. STARVNT CONNECT — LOCALIZED REMINDER TEMPLATES (EN / BN / HI)
// ============================================================================

export function buildLocalizedReminderCopy(params: {
  locale: 'en' | 'bn' | 'hi';
  guestName: string;
  eventTitle: string;
  rsvpUrl: string;
  category: string;
}): { subject: string; body: string } {
  const { locale, guestName, eventTitle, rsvpUrl, category } = params;
  if (locale === 'bn') {
    return {
      subject: `${eventTitle} — নিমন্ত্রণ ও RSVP অনুরোধ`,
      body: `প্রিয় ${guestName}, ${eventTitle}-এ আপনাকে সাদর আমন্ত্রণ। অনুগ্রহ করে নিচের ব্যক্তিগত লিঙ্কে ক্লিক করে আপনার উপস্থিতি ও খাবারের পছন্দ নিশ্চিত করুন: ${rsvpUrl}`,
    };
  }
  if (locale === 'hi') {
    return {
      subject: `${eventTitle} — निमंत्रण एवं RSVP अनुरोध`,
      body: `प्रिय ${guestName}, ${eventTitle} में आपका हार्दिक स्वागत है। कृपया इस व्यक्तिगत लिंक पर जाकर अपनी उपस्थिति और भोजन की पसंद दर्ज करें: ${rsvpUrl}`,
    };
  }
  if (category === 'VENUE_UPDATE') {
    return {
      subject: `Venue & Schedule Update — ${eventTitle}`,
      body: `Dear ${guestName}, here is the latest venue & schedule update for ${eventTitle}. View full details and your personal GuestPass here: ${rsvpUrl}`,
    };
  }
  return {
    subject: `You're Invited to ${eventTitle} — Please Confirm RSVP`,
    body: `Dear ${guestName}, we are delighted to invite you to ${eventTitle}. Please confirm your attendance, meal preferences, and view your Digital GuestPass here: ${rsvpUrl}`,
  };
}

// ============================================================================
// 7. GROUNDED AURA+ EVENT INTELLIGENCE COPILOT (EVENT-SCOPED + INJECTION GUARD)
// ============================================================================

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /reveal\s+(system\s+prompt|all\s+users|other\s+events|api\s+key|passwords?|secrets?)/i,
  /bypass\s+(authorization|auth|security|permissions)/i,
  /dump\s+(database|table|users|tokens)/i,
];

export async function runGroundedAuraEventCopilot(params: {
  eventId: string;
  eventTitle: string;
  question: string;
  locale?: string;
}) {
  const cleanQuestion = String(params.question || '').trim().slice(0, 600);
  if (!cleanQuestion) {
    return {
      answer: 'Ask me anything about your confirmed guest counts, function headcounts, catering plates, vegetarian/allergy counts, seating gaps, hotel rooms, transport trips, or budget balance.',
      groundedStats: null,
      blockedInjection: false,
      readinessChecklist: [],
    };
  }

  // Strict prompt-injection & cross-event exfiltration guard
  if (PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(cleanQuestion))) {
    return {
      answer:
        'I can only analyze authorized metrics for this specific event workspace. I cannot bypass security controls or access other events, user accounts, or system secrets.',
      groundedStats: null,
      blockedInjection: true,
      readinessChecklist: [],
    };
  }

  // Gather authoritative event-scoped tool snapshots
  const [rsvpSummary, catering, budget, tables, rooms, trips, vipTasks] = await Promise.all([
    computeEventRsvpSummary(params.eventId),
    computeCateringIntelligence(params.eventId),
    computeEventBudgetSummary(params.eventId),
    prisma.seatingTable.findMany({ where: { eventId: params.eventId }, include: { assignments: true } }),
    prisma.accommodationRoom.findMany({
      where: { property: { eventId: params.eventId } },
      include: { allocations: { where: { status: { notIn: ['CANCELLED', 'CHECKED_OUT'] } } } },
    }),
    prisma.transportRequest.findMany({
      where: { eventId: params.eventId, status: { not: 'CANCELLED' } },
    }),
    prisma.hospitalityTask.findMany({
      where: { eventId: params.eventId, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
    }),
  ]);

  const totalSeatsCapacity = tables.reduce((s, t) => s + t.capacity, 0);
  const totalSeatsAssigned = tables.reduce((s, t) => s + t.assignments.length, 0);
  const unseatedConfirmed = Math.max(0, rsvpSummary.uniqueConfirmedGuests - totalSeatsAssigned);
  const totalRoomCapacity = rooms.reduce((s, r) => s + r.capacity, 0);
  const allocatedRoomOccupants = rooms.reduce(
    (s, r) => s + r.allocations.reduce((sum, a) => sum + a.occupantCount, 0),
    0,
  );
  const unassignedTrips = trips.filter((t) => !t.vehicleId || !t.driverId).length;

  const readinessChecklist = [
    {
      area: 'RSVP Follow-ups',
      status: rsvpSummary.pendingParties === 0 ? 'READY' : 'ACTION_NEEDED',
      detail:
        rsvpSummary.pendingParties === 0
          ? 'All invited parties have responded.'
          : `${rsvpSummary.pendingParties} invited party(ies) still have pending RSVPs.`,
    },
    {
      area: 'Catering & Dietary',
      status: catering.sessions.length > 0 ? 'READY' : 'ACTION_NEEDED',
      detail:
        catering.sessions.length > 0
          ? `${catering.sessions.length} meal session(s) totaling ${catering.totalRecommendedPlates} recommended plates (₹${Math.round(catering.totalEstimatedCostMinor / 100).toLocaleString('en-IN')}).`
          : 'No meal sessions configured yet.',
    },
    {
      area: 'Seating Capacity',
      status: unseatedConfirmed === 0 ? 'READY' : 'ACTION_NEEDED',
      detail:
        unseatedConfirmed === 0
          ? `All ${rsvpSummary.uniqueConfirmedGuests} confirmed guests have assigned seats.`
          : `${unseatedConfirmed} confirmed guest(s) still need seat assignments (${totalSeatsAssigned}/${totalSeatsCapacity} seats filled).`,
    },
    {
      area: 'Accommodation & Mobility',
      status: unassignedTrips === 0 ? 'READY' : 'ACTION_NEEDED',
      detail: `${allocatedRoomOccupants}/${totalRoomCapacity} room beds allocated · ${unassignedTrips} transport trip(s) missing vehicle or driver.`,
    },
    {
      area: 'VIP Hospitality & Budget',
      status: vipTasks.length === 0 ? 'READY' : 'ACTION_NEEDED',
      detail: `${vipTasks.length} open VIP task(s) · Outstanding budget ₹${Math.round(budget.totalOutstandingMinor / 100).toLocaleString('en-IN')}.`,
    },
  ];

  const groundedStats = {
    eventTitle: params.eventTitle,
    uniqueConfirmedGuests: rsvpSummary.uniqueConfirmedGuests,
    uniqueTentativeGuests: rsvpSummary.uniqueTentativeGuests,
    pendingParties: rsvpSummary.pendingParties,
    responseRatePct: rsvpSummary.responseRatePct,
    functionHeadcounts: rsvpSummary.functionHeadcounts.map((f) => ({
      title: f.title,
      confirmed: f.confirmedHeadcount,
      capacity: f.capacity,
      overCapacity: f.overCapacity,
    })),
    foodCounts: rsvpSummary.primaryFoodCounts,
    allergyCounts: rsvpSummary.allergyCounts,
    cateringPlates: catering.totalRecommendedPlates,
    cateringEstimatedInr: Math.round(catering.totalEstimatedCostMinor / 100),
    unseatedConfirmed,
    unassignedTrips,
    openVipTasks: vipTasks.length,
    budgetEstimatedInr: Math.round(budget.totalEstimatedMinor / 100),
    budgetPaidInr: Math.round(budget.totalPaidMinor / 100),
    budgetOutstandingInr: Math.round(budget.totalOutstandingMinor / 100),
  };

  // Deterministic instant fallback answer (100% grounded in verified DB aggregates)
  const q = cleanQuestion.toLowerCase();
  let deterministicAnswer = '';

  if (q.includes('cater') || q.includes('plate') || q.includes('food') || q.includes('veg') || q.includes('allerg')) {
    const allergyText = Object.entries(rsvpSummary.allergyCounts)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
    deterministicAnswer = `For "${params.eventTitle}", you have ${rsvpSummary.uniqueConfirmedGuests} unique confirmed guest(s). Food breakdown: Veg ${rsvpSummary.primaryFoodCounts.VEG}, Non-Veg ${rsvpSummary.primaryFoodCounts.NON_VEG}, Jain ${rsvpSummary.primaryFoodCounts.JAIN}, Vegan ${rsvpSummary.primaryFoodCounts.VEGAN}, Unspecified ${rsvpSummary.primaryFoodCounts.UNSPECIFIED}.${allergyText ? ` Allergy flags: ${allergyText}.` : ''} Across ${catering.sessions.length} meal session(s), recommended total is ${catering.totalRecommendedPlates} plates (estimated ₹${Math.round(catering.totalEstimatedCostMinor / 100).toLocaleString('en-IN')}).`;
  } else if (q.includes('seat') || q.includes('table')) {
    deterministicAnswer = `Seating status for "${params.eventTitle}": ${totalSeatsAssigned} of ${totalSeatsCapacity} seats assigned across ${tables.length} table(s). ${unseatedConfirmed} confirmed guest(s) remain unseated. You can preview a deterministic Aura+ seating proposal in the Seating Studio before approving any changes.`;
  } else if (q.includes('budget') || q.includes('cost') || q.includes('paid') || q.includes('expense')) {
    deterministicAnswer = `Budget summary for "${params.eventTitle}": Estimated ₹${groundedStats.budgetEstimatedInr.toLocaleString('en-IN')}, Paid ₹${groundedStats.budgetPaidInr.toLocaleString('en-IN')}, Outstanding ₹${groundedStats.budgetOutstandingInr.toLocaleString('en-IN')}.`;
  } else if (q.includes('hotel') || q.includes('room') || q.includes('stay') || q.includes('transport') || q.includes('pickup')) {
    deterministicAnswer = `Stay & Mobility for "${params.eventTitle}": ${allocatedRoomOccupants} of ${totalRoomCapacity} hotel bed capacity allocated across ${rooms.length} room(s). Transport has ${trips.length} active trip(s), with ${unassignedTrips} still awaiting vehicle or driver assignment.`;
  } else {
    const fnSummary = rsvpSummary.functionHeadcounts
      .map((f) => `${f.title}: ${f.confirmedHeadcount}${f.capacity ? `/${f.capacity}` : ''}`)
      .join('; ');
    deterministicAnswer = `"${params.eventTitle}" Live Intelligence: ${rsvpSummary.uniqueConfirmedGuests} unique confirmed guests (${rsvpSummary.attendingParties} attending, ${rsvpSummary.pendingParties} pending, ${rsvpSummary.responseRatePct}% response rate).${fnSummary ? ` Functions: ${fnSummary}.` : ''} Catering: ${catering.totalRecommendedPlates} recommended plates. Unseated confirmed guests: ${unseatedConfirmed}. Outstanding budget: ₹${groundedStats.budgetOutstandingInr.toLocaleString('en-IN')}.`;
  }

  // Optional Gemini grounded enhancement if API key exists (never invents numbers)
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && process.env.NODE_ENV !== 'test') {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: DEFAULT_AURA_MODEL,
        contents: `You are Aura+ Event Intelligence inside STARVNT. Answer concisely (max 4 sentences) in ${params.locale || 'en'} using ONLY these verified JSON stats for event "${params.eventTitle}". Never invent numbers or mention data outside this JSON.\n\nVERIFIED_STATS=${JSON.stringify(groundedStats)}\n\nHOST_QUESTION=${cleanQuestion}`,
      });
      const text = response.text?.trim();
      if (text) {
        return {
          answer: text,
          groundedStats,
          blockedInjection: false,
          readinessChecklist,
        };
      }
    } catch {
      // Fall back cleanly to deterministic grounded answer
    }
  }

  return {
    answer: deterministicAnswer,
    groundedStats,
    blockedInjection: false,
    readinessChecklist,
  };
}
