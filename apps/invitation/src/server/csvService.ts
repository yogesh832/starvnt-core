import type { Guest, RSVP, WeddingEvent } from '@prisma/client';
import { safeJsonParse } from './validationService.ts';

export function escapeCsvCell(value: unknown): string {
  let str = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface CeremonyAttendanceSummary {
  ceremonyId: string;
  titleBn: string;
  titleEn: string;
  confirmedGuests: number;
  maybeGuests: number;
  declinedResponses: number;
}

export function computeWeddingRsvpStats(rsvps: RSVP[], ceremonies: WeddingEvent[]) {
  let confirmedResponses = 0;
  let declinedResponses = 0;
  let maybeResponses = 0;
  let totalExpectedAttendees = 0;

  const byCeremony = new Map<string, CeremonyAttendanceSummary>();
  for (const c of ceremonies) {
    byCeremony.set(c.id, {
      ceremonyId: c.id,
      titleBn: c.titleBn,
      titleEn: c.titleEn || c.titleBn,
      confirmedGuests: 0,
      maybeGuests: 0,
      declinedResponses: 0,
    });
  }

  for (const r of rsvps) {
    if (r.attendanceStatus === 'ATTENDING') {
      confirmedResponses += 1;
      totalExpectedAttendees += r.attendeeCount;
    } else if (r.attendanceStatus === 'DECLINED') {
      declinedResponses += 1;
    } else if (r.attendanceStatus === 'MAYBE') {
      maybeResponses += 1;
    }

    const ids = safeJsonParse<string[]>(r.selectedCeremonyIdsJson, []);
    for (const cid of ids) {
      const entry = byCeremony.get(cid);
      if (!entry) continue;
      if (r.attendanceStatus === 'ATTENDING') entry.confirmedGuests += r.attendeeCount;
      else if (r.attendanceStatus === 'MAYBE') entry.maybeGuests += r.attendeeCount;
      else if (r.attendanceStatus === 'DECLINED') entry.declinedResponses += 1;
    }
  }

  return {
    totalResponses: rsvps.length,
    confirmedResponses,
    declinedResponses,
    maybeResponses,
    totalExpectedAttendees,
    ceremonyAttendance: Array.from(byCeremony.values()),
  };
}

export function buildRsvpCsv(rsvps: RSVP[], ceremonies: WeddingEvent[]): string {
  const titleById = new Map(ceremonies.map((c) => [c.id, c.titleEn || c.titleBn]));
  const headers = [
    'Guest Name',
    'Attendance Status',
    'Attendees',
    'Selected Ceremonies',
    'Dietary Preferences',
    'Personal Message',
    'Channel',
    'Submitted At (UTC)',
  ];
  const rows = rsvps.map((r) => {
    const ids = safeJsonParse<string[]>(r.selectedCeremonyIdsJson, []);
    const ceremonyNames = ids.map((id) => titleById.get(id) || id).join('; ');
    return [
      escapeCsvCell(r.guestName),
      escapeCsvCell(r.attendanceStatus),
      escapeCsvCell(r.attendeeCount),
      escapeCsvCell(ceremonyNames),
      escapeCsvCell(r.dietaryPreferences),
      escapeCsvCell(r.personalMessage),
      escapeCsvCell(r.channel),
      escapeCsvCell(r.createdAt.toISOString()),
    ].join(',');
  });
  return [headers.join(','), ...rows].join('\r\n') + '\r\n';
}

export function buildGuestListCsv(guests: Guest[]): string {
  const headers = ['Full Name', 'Family Side', 'Max Party Size', 'Phone (E.164)', 'Email', 'Notes'];
  const rows = guests.map((g) =>
    [
      escapeCsvCell(g.fullName),
      escapeCsvCell(g.familySide),
      escapeCsvCell(g.maxPartySize),
      escapeCsvCell(g.phoneE164 || ''),
      escapeCsvCell(g.email || ''),
      escapeCsvCell(g.notes),
    ].join(',')
  );
  return [headers.join(','), ...rows].join('\r\n') + '\r\n';
}
