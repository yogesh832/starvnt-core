import type { Wedding, WeddingEvent } from '@prisma/client';

function formatUtcIcsDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function escapeIcsText(input: string): string {
  return String(input || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldLine(line: string): string {
  if (line.length <= 74) return line;
  const out: string[] = [];
  let i = 0;
  while (i < line.length) {
    const len = i === 0 ? 74 : 73;
    out.push((i === 0 ? '' : ' ') + line.slice(i, i + len));
    i += len;
  }
  return out.join('\r\n');
}

export function buildWeddingIcs(
  wedding: Wedding & { events: WeddingEvent[] },
  options?: { ceremonyId?: string; lang?: 'bn' | 'en' }
): { filename: string; content: string } {
  const isEn = options?.lang === 'en';
  const bride = (isEn ? wedding.brideNameEn || wedding.brideNameBn : wedding.brideNameBn || wedding.brideNameEn).trim();
  const groom = (isEn ? wedding.groomNameEn || wedding.groomNameBn : wedding.groomNameBn || wedding.groomNameEn).trim();
  const coupleTitle = [groom, bride].filter(Boolean).join(isEn ? ' & ' : ' ও ') || wedding.slug;

  const targetCeremony = options?.ceremonyId
    ? wedding.events.find((e) => e.id === options.ceremonyId && e.eventDateUtc)
    : undefined;

  let summary = isEn ? `Wedding: ${coupleTitle}` : `শুভ বিবাহ: ${coupleTitle}`;
  let start = wedding.weddingDateUtc || new Date();
  let end = wedding.weddingEndUtc || new Date(start.getTime() + 4 * 60 * 60 * 1000);
  let location = [
    isEn ? wedding.venueNameEn || wedding.venueNameBn : wedding.venueNameBn || wedding.venueNameEn,
    isEn ? wedding.venueAddressEn || wedding.venueAddressBn : wedding.venueAddressBn || wedding.venueAddressEn,
  ]
    .filter(Boolean)
    .join(', ');
  let description =
    (isEn ? wedding.invitationMessageEn || wedding.invitationMessageBn : wedding.invitationMessageBn || wedding.invitationMessageEn) ||
    'STARVNT Wedding Storybook';
  let uidKey = wedding.slug;

  if (targetCeremony && targetCeremony.eventDateUtc) {
    const cTitle = isEn ? targetCeremony.titleEn || targetCeremony.titleBn : targetCeremony.titleBn || targetCeremony.titleEn;
    summary = `${cTitle} — ${coupleTitle}`;
    start = targetCeremony.eventDateUtc;
    end = targetCeremony.endDateUtc || new Date(start.getTime() + 3 * 60 * 60 * 1000);
    location = [
      isEn ? targetCeremony.venueNameEn || targetCeremony.venueNameBn : targetCeremony.venueNameBn || targetCeremony.venueNameEn,
      isEn ? targetCeremony.venueAddressEn || targetCeremony.venueAddressBn : targetCeremony.venueAddressBn || targetCeremony.venueAddressEn,
    ]
      .filter(Boolean)
      .join(', ');
    uidKey = `${wedding.slug}-${targetCeremony.id}`;
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//StarVnt Entertainment//STARVNT Wedding Storybook//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    foldLine(`UID:${uidKey}@wedding.starvnt.com`),
    `DTSTAMP:${formatUtcIcsDate(new Date())}`,
    `DTSTART:${formatUtcIcsDate(start)}`,
    `DTEND:${formatUtcIcsDate(end)}`,
    foldLine(`SUMMARY:${escapeIcsText(summary)}`),
    foldLine(`DESCRIPTION:${escapeIcsText(description)}`),
    foldLine(`LOCATION:${escapeIcsText(location)}`),
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return {
    filename: `${uidKey.replace(/[^a-zA-Z0-9_-]/g, '-')}.ics`,
    content: lines.join('\r\n') + '\r\n',
  };
}
