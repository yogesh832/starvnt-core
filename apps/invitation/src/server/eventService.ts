import { prisma } from './db.ts';
import { BUILTIN_EVENT_CATEGORIES, getCategoryDef, type EventCategoryDef } from './eventCategories.ts';
import type { PublishedEventSnapshot } from './eventSsrService.ts';
import { getLocaleDef } from './locales.ts';
import { safeJsonParse } from './validationService.ts';

export async function getAllCategoriesWithCustom(): Promise<EventCategoryDef[]> {
  const customRows = await prisma.eventCategoryConfig.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
  });
  const merged = [...BUILTIN_EVENT_CATEGORIES];
  for (const row of customRows) {
    const customDef: EventCategoryDef = {
      key: row.key,
      group: (row.group as EventCategoryDef['group']) || 'CUSTOM',
      label: row.label,
      description: row.description,
      rsvpMode: (row.rsvpMode as EventCategoryDef['rsvpMode']) || 'PERSONAL_RSVP',
      ticketingEligible: row.ticketingEligible,
      defaultThemeFamily: (row.defaultThemeFamily as EventCategoryDef['defaultThemeFamily']) || 'CORPORATE',
      defaultTone: row.defaultTone || 'Friendly',
      defaultSections: safeJsonParse<string[]>(row.defaultSectionsJson, [
        'cover',
        'intro',
        'details',
        'schedule',
        'venue',
        'rsvp',
        'contact',
      ]),
      fields: safeJsonParse<EventCategoryDef['fields']>(row.fieldsJson, []),
    };
    const existingIdx = merged.findIndex((c) => c.key === row.key);
    if (existingIdx >= 0) {
      merged[existingIdx] = customDef;
    } else {
      merged.push(customDef);
    }
  }
  return merged;
}

export async function resolveCategoryDef(categoryKey: string): Promise<EventCategoryDef> {
  const custom = await prisma.eventCategoryConfig.findUnique({ where: { key: categoryKey } });
  if (custom && custom.isActive) {
    return {
      key: custom.key,
      group: (custom.group as EventCategoryDef['group']) || 'CUSTOM',
      label: custom.label,
      description: custom.description,
      rsvpMode: (custom.rsvpMode as EventCategoryDef['rsvpMode']) || 'PERSONAL_RSVP',
      ticketingEligible: custom.ticketingEligible,
      defaultThemeFamily: (custom.defaultThemeFamily as EventCategoryDef['defaultThemeFamily']) || 'CORPORATE',
      defaultTone: custom.defaultTone || 'Friendly',
      defaultSections: safeJsonParse<string[]>(custom.defaultSectionsJson, ['cover', 'intro', 'details', 'rsvp', 'contact']),
      fields: safeJsonParse<EventCategoryDef['fields']>(custom.fieldsJson, []),
    };
  }
  return getCategoryDef(categoryKey);
}

export function extractTranslatableSourceFields(event: {
  titleEn: string;
  subtitleEn: string;
  descriptionEn: string;
  welcomeMessageEn: string;
  thankYouMessageEn: string;
  hostNameEn: string;
  categoryDataJson: string;
  scheduleItems?: Array<{ id: string; titleEn: string; descriptionEn: string; dressCodeEn: string }>;
  participants?: Array<{ id: string; designationEn: string; bioEn: string }>;
  mediaAssets?: Array<{ id: string; captionEn: string }>;
}): Array<{ fieldKey: string; text: string }> {
  const out: Array<{ fieldKey: string; text: string }> = [];
  const push = (fieldKey: string, val: string | null | undefined) => {
    const trimmed = (val || '').trim();
    if (trimmed) out.push({ fieldKey, text: trimmed });
  };

  push('title', event.titleEn);
  push('subtitle', event.subtitleEn);
  push('description', event.descriptionEn);
  push('welcomeMessage', event.welcomeMessageEn);
  push('thankYouMessage', event.thankYouMessageEn);
  push('hostName', event.hostNameEn);

  const catData = safeJsonParse<Record<string, string>>(event.categoryDataJson, {});
  for (const [k, v] of Object.entries(catData)) {
    if (typeof v === 'string' && v.trim()) {
      push(`cat.${k}`, v);
    }
  }

  for (const s of event.scheduleItems || []) {
    push(`sched.${s.id}.title`, s.titleEn);
    push(`sched.${s.id}.description`, s.descriptionEn);
    push(`sched.${s.id}.dressCode`, s.dressCodeEn);
  }
  for (const p of event.participants || []) {
    push(`part.${p.id}.designation`, p.designationEn);
    push(`part.${p.id}.bio`, p.bioEn);
  }
  for (const m of event.mediaAssets || []) {
    push(`media.${m.id}.caption`, m.captionEn);
  }

  return out;
}

export async function buildEventSnapshot(
  eventId: string,
  options?: { includeDraftTranslations?: boolean }
): Promise<PublishedEventSnapshot> {
  const event = await prisma.event.findUniqueOrThrow({
    where: { id: eventId },
    include: {
      scheduleItems: { orderBy: { sortOrder: 'asc' } },
      participants: { orderBy: { sortOrder: 'asc' } },
      mediaAssets: { orderBy: { createdAt: 'asc' } },
      ticketTypes: { where: { isActive: true }, orderBy: { createdAt: 'asc' } },
      translations: true,
    },
  });

  const mediaById = new Map(event.mediaAssets.map((m) => [m.id, m]));
  const cover = event.coverMediaId
    ? mediaById.get(event.coverMediaId) || null
    : event.mediaAssets.find((m) => m.category === 'COVER' && !m.isPrivate) || null;
  const bgAudio = event.backgroundAudioMediaId
    ? mediaById.get(event.backgroundAudioMediaId) || null
    : event.mediaAssets.find((m) => m.category === 'AUDIO' && !m.isPrivate) || null;

  const translationsByLocale: Record<string, Record<string, string>> = {};
  for (const tr of event.translations) {
    const textToUse = options?.includeDraftTranslations
      ? tr.approvedText || tr.generatedText
      : tr.status === 'APPROVED' && tr.approvedText
        ? tr.approvedText
        : '';
    if (!textToUse) continue;
    if (!translationsByLocale[tr.locale]) translationsByLocale[tr.locale] = {};
    translationsByLocale[tr.locale][tr.fieldKey] = textToUse;
  }

  const enabledLocales = safeJsonParse<string[]>(event.enabledLocalesJson, ['en']);
  const normalizedLocales = Array.from(new Set(enabledLocales.length > 0 ? enabledLocales : ['en']));

  return {
    eventId: event.id,
    slug: event.slug,
    categoryKey: event.categoryKey,
    visibility: event.visibility,
    themeKey: event.themeKey,
    themeOverrides: safeJsonParse<Record<string, string>>(event.themeOverridesJson, {}),
    defaultLocale: event.defaultLocale || 'en',
    enabledLocales: normalizedLocales,
    sections: safeJsonParse<Array<{ key: string; enabled: boolean }>>(event.sectionsJson, []),
    startUtc: event.startUtc ? event.startUtc.toISOString() : null,
    endUtc: event.endUtc ? event.endUtc.toISOString() : null,
    displayTimezone: event.displayTimezone || 'Asia/Kolkata',
    venueName: event.venueName,
    venueAddress: event.venueAddress,
    venueMapsUrl: event.venueMapsUrl,
    isVirtual: event.isVirtual,
    contactLabel: event.contactLabel,
    contactPhoneE164: event.contactPhoneE164,
    contactPhoneApproved: event.contactPhoneApproved,
    contactEmail: event.contactEmail,
    rsvpCapacity: event.rsvpCapacity,
    allowGuestMessages: event.allowGuestMessages,
    allowConcierge: event.allowConcierge,
    ticketingEnabled: event.ticketingEnabled,
    currency: event.currency || 'INR',
    coverMediaUrl: cover && !cover.isPrivate ? cover.url : null,
    coverFocalX: cover ? cover.focalX : 50,
    coverFocalY: cover ? cover.focalY : 50,
    backgroundAudioUrl: bgAudio && !bgAudio.isPrivate ? bgAudio.url : null,
    reducedMotion: Boolean(event.reducedMotion),
    source: {
      title: event.titleEn,
      subtitle: event.subtitleEn,
      description: event.descriptionEn,
      welcomeMessage: event.welcomeMessageEn,
      thankYouMessage: event.thankYouMessageEn,
      hostName: event.hostNameEn,
      categoryData: safeJsonParse<Record<string, string>>(event.categoryDataJson, {}),
    },
    scheduleItems: event.scheduleItems.map((s) => ({
      id: s.id,
      titleEn: s.titleEn,
      descriptionEn: s.descriptionEn,
      startUtc: s.startUtc ? s.startUtc.toISOString() : null,
      endUtc: s.endUtc ? s.endUtc.toISOString() : null,
      venueName: s.venueName,
      dressCodeEn: s.dressCodeEn,
      mapsUrl: s.mapsUrl,
    })),
    participants: event.participants.map((p) => {
      const photo = p.mediaAssetId ? mediaById.get(p.mediaAssetId) : null;
      return {
        id: p.id,
        roleType: p.roleType,
        name: p.name,
        designationEn: p.designationEn,
        bioEn: p.bioEn,
        photoUrl: photo && !photo.isPrivate ? photo.url : null,
      };
    }),
    gallery: event.mediaAssets
      .filter((m) => !m.isPrivate && (m.category === 'GALLERY' || m.category === 'COVER'))
      .map((m) => ({
        id: m.id,
        url: m.url,
        captionEn: m.captionEn,
        focalX: m.focalX,
        focalY: m.focalY,
        mimeType: m.mimeType,
      })),
    ticketTypes: event.ticketTypes.map((tt) => ({
      id: tt.id,
      name: tt.name,
      description: tt.description,
      priceMinorUnits: tt.priceMinorUnits,
      currency: tt.currency,
      capacity: tt.capacity,
      soldCount: tt.soldCount,
    })),
    translations: translationsByLocale,
  };
}

const MONTH_INDEX: Record<string, number> = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

function detectDescriptionDateMismatch(
  descriptionEn: string | undefined,
  startUtc: Date | null,
  displayTimezone: string | undefined
): string | null {
  if (!descriptionEn || !startUtc) return null;
  const tz = displayTimezone || 'Asia/Kolkata';
  let localMonth = 0;
  let localDay = 0;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(startUtc);
    localMonth = Number(parts.find((p) => p.type === 'month')?.value || 0);
    localDay = Number(parts.find((p) => p.type === 'day')?.value || 0);
  } catch {
    return null;
  }
  if (!localMonth || !localDay) return null;

  // Match "December 18", "18 December", "Dec 18", "18th Dec"
  const pattern1 = /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi;
  const pattern2 = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.?\b/gi;

  const mentioned: Array<{ month: number; day: number; raw: string }> = [];
  for (const m of descriptionEn.matchAll(pattern1)) {
    const month = MONTH_INDEX[m[1].toLowerCase()];
    const day = Number(m[2]);
    if (month && day >= 1 && day <= 31) mentioned.push({ month, day, raw: m[0] });
  }
  for (const m of descriptionEn.matchAll(pattern2)) {
    const day = Number(m[1]);
    const month = MONTH_INDEX[m[2].toLowerCase()];
    if (month && day >= 1 && day <= 31) mentioned.push({ month, day, raw: m[0] });
  }

  if (mentioned.length === 0) return null;
  const hasMatch = mentioned.some((d) => d.month === localMonth && d.day === localDay);
  if (!hasMatch) {
    return `Date mentioned in description ("${mentioned[0].raw}") does not match the scheduled event date — double-check both before publishing.`;
  }
  return null;
}

export function isValidPhoneE164(phone: string): boolean {
  const cleaned = phone.trim().replace(/[\s\-()]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(cleaned);
}

export function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function evaluateEventReadiness(event: {
  titleEn: string;
  startUtc: Date | null;
  endUtc?: Date | null;
  venueName: string;
  venueAddress?: string;
  venueMapsUrl?: string;
  contactPhoneE164?: string | null;
  descriptionEn?: string;
  displayTimezone?: string;
  isVirtual: boolean;
  visibility: string;
  accessPasswordHash: string | null;
  enabledLocalesJson: string;
  translations: Array<{ locale: string; fieldKey: string; status: string; approvedText: string | null }>;
  scheduleItems?: Array<{ titleEn: string; startUtc: Date | null; endUtc: Date | null }>;
}): { ready: boolean; blockers: string[]; warnings: string[]; percent: number } {
  const blockers: string[] = [];
  const warnings: string[] = [];

  const hasTitle = Boolean(event.titleEn.trim());
  const hasStart = Boolean(event.startUtc && !Number.isNaN(event.startUtc.getTime()));
  const endValid =
    !event.endUtc ||
    !hasStart ||
    (!Number.isNaN(event.endUtc.getTime()) && event.endUtc.getTime() > event.startUtc!.getTime());
  const hasVenue = Boolean(event.isVirtual || event.venueName.trim());
  const passwordValid = event.visibility !== 'PASSWORD_PROTECTED' || Boolean(event.accessPasswordHash);

  const phoneRaw = (event.contactPhoneE164 || '').trim();
  const phoneValid = !phoneRaw || isValidPhoneE164(phoneRaw);

  const mapsRaw = (event.venueMapsUrl || '').trim();
  const mapsValid = !mapsRaw || isValidHttpUrl(mapsRaw);

  if (!hasTitle) blockers.push('Event Title (English source) is required.');
  if (!hasStart) blockers.push('Event Date & Time is required.');
  if (!endValid) blockers.push('Event End Time must be after the Start Time.');
  if (!hasVenue) blockers.push('Venue Name is required for in-person events.');
  if (!passwordValid) {
    blockers.push('Set a Guest Access Password for Password-Protected visibility.');
  }
  if (!phoneValid) {
    blockers.push('Contact phone must include country code in international E.164 format (e.g. +919876543210).');
  }
  if (!mapsValid) {
    blockers.push('Google Maps link must be a valid https:// URL.');
  }

  let scheduleValid = true;
  if (event.scheduleItems && event.scheduleItems.length > 0) {
    for (const item of event.scheduleItems) {
      if (item.startUtc && item.endUtc && item.endUtc.getTime() < item.startUtc.getTime()) {
        scheduleValid = false;
        blockers.push(`Schedule item "${item.titleEn || 'Untitled'}" ends before it starts.`);
      }
    }
  }

  if (!event.isVirtual && event.venueName.trim() && !(event.venueAddress || '').trim()) {
    warnings.push('Add a full venue street address so guests can navigate easily.');
  }

  const dateMismatch = detectDescriptionDateMismatch(event.descriptionEn, event.startUtc, event.displayTimezone);
  if (dateMismatch) {
    warnings.push(dateMismatch);
  }

  const enabledLocales = safeJsonParse<string[]>(event.enabledLocalesJson, ['en']);
  for (const lc of enabledLocales) {
    if (lc === 'en') continue;
    const locDef = getLocaleDef(lc);
    const locRows = event.translations.filter((t) => t.locale === lc);
    const approvedTitle = locRows.find((t) => t.fieldKey === 'title' && t.status === 'APPROVED' && t.approvedText);
    const outdatedCount = locRows.filter((t) => t.status === 'OUTDATED').length;
    if (!approvedTitle) {
      warnings.push(`${locDef.nameEn} (${locDef.nativeName}) has no approved title translation yet — guests on /${lc} will see English fallback until approved.`);
    }
    if (outdatedCount > 0) {
      warnings.push(`${locDef.nameEn} has ${outdatedCount} outdated translation field(s) after recent English edits.`);
    }
  }

  const checks = [hasTitle, hasStart, endValid, hasVenue, passwordValid, phoneValid, mapsValid, scheduleValid];
  let percent = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  if (blockers.length > 0) {
    percent = Math.min(percent, 88);
  } else if (warnings.length > 0) {
    percent = Math.min(percent, 95);
  }
  return { ready: blockers.length === 0, blockers, warnings, percent };
}

export function renderEventPasswordGateHtml(slug: string, title: string): string {
  const safeSlug = slug.replace(/[^a-z0-9-]/gi, '');
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Private Event — ${safeTitle}</title>
  <meta name="robots" content="noindex, nofollow" />
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0A0A0F; color: #F5F5F5; font-family: system-ui, sans-serif; padding: 20px; }
    .box { max-width: 400px; width: 100%; background: #141422; border: 1px solid rgba(198,166,79,0.35); border-radius: 14px; padding: 28px; text-align: center; }
    h1 { font-size: 22px; color: #C6A64F; margin: 0 0 8px; }
    p { font-size: 14px; color: #B8B8C8; margin: 0 0 18px; }
    input { width: 100%; box-sizing: border-box; padding: 11px 12px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.18); background: #0A0A0F; color: #fff; font-size: 14px; margin-bottom: 12px; }
    button { width: 100%; padding: 11px; border: 0; border-radius: 8px; background: #C6A64F; color: #0A0A0F; font-weight: 700; cursor: pointer; font-size: 14px; }
    #err { color: #F87171; font-size: 13px; margin-top: 10px; }
  </style>
</head>
<body>
  <div class="box">
    <h1>${safeTitle || 'Protected Event'}</h1>
    <p>Enter the guest access password shared by the organizer.</p>
    <form id="f">
      <input id="pw" type="password" placeholder="Guest password" required />
      <button type="submit">Unlock Event</button>
      <div id="err"></div>
    </form>
  </div>
  <script>
    document.getElementById('f').addEventListener('submit', async function(e){
      e.preventDefault();
      var res = await fetch('/api/v1/public/events/${safeSlug}/unlock', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: document.getElementById('pw').value })
      });
      var j = await res.json();
      if (res.ok && j.ok) { location.reload(); }
      else { document.getElementById('err').textContent = (j.error && j.error.message) || 'Invalid password.'; }
    });
  </script>
</body>
</html>`;
}
