const escape = value => String(value ?? '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
const stamp = value => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('Saved event timestamps are required before exporting a reminder.');
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
};
// RFC 5545 lines are folded on UTF-8 byte boundaries without splitting characters.
const fold = line => {
  const encoder = new TextEncoder(); let current = '', bytes = 0; const lines = [];
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) { lines.push(current); current = ' '; bytes = 1; }
    current += character; bytes += size;
  }
  lines.push(current); return lines.join('\r\n');
};
export function externalBookingCalendar(row, reminderMinutes = 1440, now = new Date()) {
  if (!row?._id || !row.vendor || row.recordType !== 'EXTERNAL_COMMITMENT') throw new Error('Export a saved external booking.');
  if (![0, 60, 1440].includes(reminderMinutes)) throw new Error('Choose no reminder, one hour or one day.');
  if (row.status === 'CANCELLED' || ['CANCELLED', 'LOST', 'REFUNDED', 'COMPLETED'].includes(row.externalBooking?.lifecycle)) throw new Error('A closed external booking cannot create a new event reminder.');
  if (!row.startAt || !row.endAt || Date.parse(row.endAt) <= Date.parse(row.startAt)) throw new Error('Saved event timestamps are required before exporting a reminder.');
  const uid = `${row._id}.${row.vendor}@external.starvnt.com`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//STARVNT//Partner External Booking//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:${escape(uid)}`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(row.startAt)}`, `DTEND:${stamp(row.endAt)}`, `SUMMARY:${escape(row.externalBooking?.eventName || row.external?.eventType || 'External event')}`, `LOCATION:${escape(row.external?.venueName || row.serviceLocation?.city || '')}`, 'CLASS:PRIVATE', `STATUS:${['CONFIRMED', 'IN_PROGRESS'].includes(row.externalBooking?.lifecycle) ? 'CONFIRMED' : 'TENTATIVE'}`, `DESCRIPTION:${escape(`Partner-reported external booking. Not a STARVNT Core contract or verified payment. Reference: ${row._id}. Timezone: ${row.timezone || 'Asia/Kolkata'}. Check current schedule and resources in Partner OS.`)}`];
  if (reminderMinutes) lines.push('BEGIN:VALARM', `TRIGGER:-PT${reminderMinutes}M`, 'ACTION:DISPLAY', 'DESCRIPTION:External event reminder', 'END:VALARM');
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
