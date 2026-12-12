import { getCategoryDef } from './eventCategories.ts';
import { resolveThemeTokens } from './eventThemes.ts';
import { getGuestUiStrings, getLocaleDef } from './locales.ts';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/api/')) return trimmed;
  return '';
}

export interface PublishedEventSnapshot {
  eventId: string;
  slug: string;
  categoryKey: string;
  visibility: string;
  themeKey: string;
  themeOverrides: Record<string, string>;
  defaultLocale: string;
  enabledLocales: string[];
  sections: Array<{ key: string; enabled: boolean }>;
  startUtc: string | null;
  endUtc: string | null;
  displayTimezone: string;
  venueName: string;
  venueAddress: string;
  venueMapsUrl: string;
  isVirtual: boolean;
  contactLabel: string;
  contactPhoneE164: string | null;
  contactPhoneApproved: boolean;
  contactEmail: string;
  rsvpCapacity: number | null;
  allowGuestMessages: boolean;
  allowConcierge: boolean;
  ticketingEnabled: boolean;
  currency: string;
  coverMediaUrl: string | null;
  coverFocalX: number;
  coverFocalY: number;
  backgroundAudioUrl?: string | null;
  reducedMotion?: boolean;
  // Canonical English fields
  source: {
    title: string;
    subtitle: string;
    description: string;
    welcomeMessage: string;
    thankYouMessage: string;
    hostName: string;
    categoryData: Record<string, string>;
  };
  scheduleItems: Array<{
    id: string;
    titleEn: string;
    descriptionEn: string;
    startUtc: string | null;
    endUtc: string | null;
    venueName: string;
    dressCodeEn: string;
    mapsUrl: string;
  }>;
  participants: Array<{
    id: string;
    roleType: string;
    name: string;
    designationEn: string;
    bioEn: string;
    photoUrl: string | null;
  }>;
  gallery: Array<{
    id: string;
    url: string;
    captionEn: string;
    focalX: number;
    focalY: number;
    mimeType: string;
  }>;
  ticketTypes: Array<{
    id: string;
    name: string;
    description: string;
    priceMinorUnits: number;
    currency: string;
    capacity: number;
    soldCount: number;
  }>;
  // Approved translations keyed by locale -> fieldKey -> text
  translations: Record<string, Record<string, string>>;
}

export interface PersonalizedGuestContext {
  fullName: string;
  guestGroup: string;
  preferredLocale: string;
  maxPartySize: number;
  seatingLabel: string;
  hotelInfo: string;
  travelInfo: string;
  allowedScheduleIds: string[];
}

export function renderUniversalEventSsrHtml(params: {
  snapshot: PublishedEventSnapshot;
  locale: string;
  baseUrl: string;
  isPreview: boolean;
  confirmedHeadcount: number;
  approvedMessages: Array<{ authorName: string; relation: string; message: string; createdAt: string }>;
  guestContext?: PersonalizedGuestContext | null;
}): string {
  const { snapshot, locale, baseUrl, isPreview, confirmedHeadcount, approvedMessages, guestContext } = params;
  const cat = getCategoryDef(snapshot.categoryKey);
  const locDef = getLocaleDef(locale);
  const tokens = resolveThemeTokens(snapshot.themeKey, snapshot.themeOverrides);
  const ui = getGuestUiStrings(locDef.code);
  const tr = snapshot.translations[locDef.code] || {};

  const t = (fieldKey: string, fallbackEn: string) => {
    if (locDef.code === 'en') return fallbackEn;
    return tr[fieldKey] && tr[fieldKey].trim() ? tr[fieldKey] : fallbackEn;
  };

  const title = t('title', snapshot.source.title || cat.label);
  const subtitle = t('subtitle', snapshot.source.subtitle);
  const description = t('description', snapshot.source.description);
  const welcomeMessage = t('welcomeMessage', snapshot.source.welcomeMessage);
  const thankYouMessage = t('thankYouMessage', snapshot.source.thankYouMessage);
  const hostName = t('hostName', snapshot.source.hostName);

  const canonicalUrl = `${baseUrl}/i/${snapshot.slug}${locDef.code !== snapshot.defaultLocale ? `/${locDef.code}` : ''}`;
  const isPrivateOrUnlisted = snapshot.visibility !== 'PUBLIC';
  const ogImage =
    !isPrivateOrUnlisted && snapshot.coverMediaUrl
      ? snapshot.coverMediaUrl.startsWith('http')
        ? snapshot.coverMediaUrl
        : `${baseUrl}${snapshot.coverMediaUrl}`
      : '';

  const formattedDate = snapshot.startUtc
    ? new Intl.DateTimeFormat(locDef.bcp47, {
        dateStyle: 'full',
        timeStyle: 'short',
        timeZone: snapshot.displayTimezone || 'Asia/Kolkata',
      }).format(new Date(snapshot.startUtc))
    : '';

  // Lifecycle state derived from canonical timestamps
  const nowMs = Date.now();
  const startMs = snapshot.startUtc ? new Date(snapshot.startUtc).getTime() : null;
  const endMs = snapshot.endUtc ? new Date(snapshot.endUtc).getTime() : startMs ? startMs + 4 * 3600 * 1000 : null;
  const lifecycleState =
    startMs && endMs && nowMs >= startMs && nowMs <= endMs
      ? 'LIVE'
      : endMs && nowMs > endMs
        ? 'COMPLETED'
        : 'UPCOMING';

  const enabledSectionSet = new Set(
    (snapshot.sections.length > 0 ? snapshot.sections : cat.defaultSections.map((k) => ({ key: k, enabled: true })))
      .filter((s) => s.enabled)
      .map((s) => s.key)
  );

  // Filter schedule items if personalized guest has restricted allowedScheduleIds
  const visibleSchedule =
    guestContext && guestContext.allowedScheduleIds.length > 0
      ? snapshot.scheduleItems.filter((s) => guestContext.allowedScheduleIds.includes(s.id))
      : snapshot.scheduleItems;

  const remainingCapacity =
    snapshot.rsvpCapacity != null ? Math.max(0, snapshot.rsvpCapacity - confirmedHeadcount) : null;

  const hreflangs = snapshot.enabledLocales
    .map((lc) => `<link rel="alternate" hreflang="${esc(lc)}" href="${esc(`${baseUrl}/i/${snapshot.slug}/${lc}`)}" />`)
    .join('\n  ');

  const categoryDetailCards = cat.fields
    .map((f) => {
      const val = t(`cat.${f.key}`, snapshot.source.categoryData[f.key] || '');
      if (!val) return '';
      return `<div class="detail-item"><div class="detail-label">${esc(f.label)}</div><div class="detail-value">${esc(val)}</div></div>`;
    })
    .filter(Boolean)
    .join('');

  const localeSwitcher =
    snapshot.enabledLocales.length > 1
      ? `<nav class="locale-bar" aria-label="Language Selector">${snapshot.enabledLocales
          .map((lc) => {
            const ld = getLocaleDef(lc);
            const active = lc === locDef.code;
            const href = isPreview
              ? `/api/v1/events/${encodeURIComponent(snapshot.eventId)}/preview-html?locale=${encodeURIComponent(lc)}`
              : `/i/${encodeURIComponent(snapshot.slug)}/${encodeURIComponent(lc)}`;
            return `<a href="${esc(href)}" class="loc-btn ${active ? 'active' : ''}" hreflang="${esc(lc)}">${esc(ld.nativeName)}</a>`;
          })
          .join('')}</nav>`
      : '';

  const motifDivider =
    tokens.motif === 'alpana'
      ? `<svg viewBox="0 0 220 26" class="motif" aria-hidden="true"><path d="M12 13H86M134 13H208" stroke="${esc(tokens.accent)}" stroke-width="1"/><path d="M110 3L120 13L110 23L100 13Z" fill="${esc(tokens.primary)}" stroke="${esc(tokens.accent)}" stroke-width="1"/></svg>`
      : `<div class="rule"></div>`;

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(`${title}${formattedDate ? ` · ${formattedDate}` : ''} — ${canonicalUrl}`)}`;

  const eventJsonLdObj = !isPrivateOrUnlisted
    ? {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Event',
            name: title,
            description: description || subtitle || title,
            url: canonicalUrl,
            ...(snapshot.startUtc ? { startDate: snapshot.startUtc } : {}),
            ...(snapshot.endUtc ? { endDate: snapshot.endUtc } : {}),
            eventAttendanceMode: snapshot.isVirtual
              ? 'https://schema.org/OnlineEventAttendanceMode'
              : 'https://schema.org/OfflineEventAttendanceMode',
            eventStatus: 'https://schema.org/EventScheduled',
            ...(ogImage ? { image: [ogImage] } : {}),
            location: snapshot.isVirtual
              ? { '@type': 'VirtualLocation', url: canonicalUrl }
              : {
                  '@type': 'Place',
                  name: snapshot.venueName || 'Event Venue',
                  ...(snapshot.venueAddress ? { address: snapshot.venueAddress } : {}),
                },
            ...(hostName
              ? {
                  organizer: {
                    '@type': 'Organization',
                    name: hostName,
                  },
                }
              : {}),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'STARVNT', item: `${baseUrl}/` },
              { '@type': 'ListItem', position: 2, name: 'Discover Events', item: `${baseUrl}/discover` },
              { '@type': 'ListItem', position: 3, name: title, item: canonicalUrl },
            ],
          },
        ],
      }
    : null;
  const safeJsonLd = eventJsonLdObj ? JSON.stringify(eventJsonLdObj).replace(/<\/script/gi, '<\\/script') : '';

  return `<!DOCTYPE html>
<html lang="${esc(locDef.code)}" dir="${esc(locDef.dir)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)} — STARVNT</title>
  <meta name="description" content="${esc(description || subtitle || title)}" />
  ${isPrivateOrUnlisted ? '<meta name="robots" content="noindex, nofollow" />' : ''}
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  ${hreflangs}
  ${
    !isPrivateOrUnlisted
      ? `<meta property="og:site_name" content="STARVNT" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description || subtitle || formattedDate)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description || subtitle || formattedDate)}" />
  ${ogImage ? `<meta property="og:image" content="${esc(ogImage)}" />` : ''}
  <script type="application/ld+json">${safeJsonLd}</script>`
      : ''
  }
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Hind+Siliguri:wght@400;500;600&family=Noto+Sans+Arabic:wght@400;600&family=Noto+Sans+Devanagari:wght@400;600&family=Noto+Serif+Bengali:wght@500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: ${esc(tokens.bg)};
      --surface: ${esc(tokens.surface)};
      --primary: ${esc(tokens.primary)};
      --secondary: ${esc(tokens.secondary)};
      --accent: ${esc(tokens.accent)};
      --ink: ${esc(tokens.ink)};
      --muted: ${esc(tokens.muted)};
      --border: ${esc(tokens.border)};
      --radius: ${esc(tokens.radius)};
    }
    * { box-sizing: border-box; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
    }
    body[data-reduced-motion="true"] *, body[data-reduced-motion="true"] *::before, body[data-reduced-motion="true"] *::after {
      animation-duration: 0.01ms !important; transition-duration: 0.01ms !important;
    }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: ${tokens.fontBody}, 'Noto Sans Devanagari', 'Noto Sans Arabic', system-ui, sans-serif;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }
    .audio-bar {
      position: fixed; bottom: 16px; right: 16px; z-index: 40;
      display: inline-flex; align-items: center; gap: 8px;
      padding: 10px 14px; border-radius: 999px;
      background: var(--surface); color: var(--ink);
      border: 1px solid var(--border); box-shadow: 0 8px 24px rgba(0,0,0,0.18);
      font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .wrap { max-width: 760px; margin: 0 auto; padding: 20px 16px 64px; }
    .preview-strip {
      background: #C6A64F; color: #0A0A0F; text-align: center; padding: 8px 12px;
      font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
    }
    .topbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
    .cat-tag { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--secondary); }
    .locale-bar { display: flex; flex-wrap: wrap; gap: 6px; }
    .loc-btn {
      font-size: 12px; padding: 5px 10px; border-radius: 6px; text-decoration: none;
      border: 1px solid var(--border); color: var(--muted); background: var(--surface);
    }
    .loc-btn.active { background: var(--primary); color: var(--bg); border-color: var(--primary); font-weight: 600; }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
      padding: 26px 22px; margin-bottom: 18px;
    }
    .hero { text-align: center; padding: 34px 22px; }
    .hero-img {
      width: 100%; max-height: 360px; object-fit: cover; border-radius: calc(var(--radius) - 4px);
      margin-bottom: 22px; border: 1px solid var(--border);
    }
    h1 {
      font-family: ${tokens.fontDisplay}, 'Noto Serif Bengali', 'Noto Sans Devanagari', serif;
      font-size: clamp(30px, 6vw, 48px); line-height: 1.15; margin: 10px 0 8px; color: var(--primary);
    }
    h2 {
      font-family: ${tokens.fontDisplay}, 'Noto Serif Bengali', 'Noto Sans Devanagari', serif;
      font-size: 26px; margin: 0 0 14px; color: var(--primary);
    }
    .subtitle { font-size: 16px; color: var(--muted); margin: 0 0 14px; }
    .date-line { font-size: 15px; font-weight: 600; color: var(--ink); margin: 12px 0; }
    .motif { display: block; width: 180px; height: 22px; margin: 14px auto; }
    .rule { width: 56px; height: 2px; background: var(--accent); margin: 14px auto; }
    .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 20px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 11px 18px; border-radius: 8px; font-size: 13px; font-weight: 600;
      text-decoration: none; cursor: pointer; border: 1px solid var(--border);
      background: var(--surface); color: var(--ink);
    }
    .btn-primary { background: var(--primary); color: var(--bg); border-color: var(--primary); }
    .countdown { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 20px; }
    .cd-box { border: 1px solid var(--border); border-radius: 8px; padding: 10px 6px; text-align: center; }
    .cd-num { font-size: 22px; font-weight: 700; color: var(--primary); font-variant-numeric: tabular-nums; }
    .cd-lbl { font-size: 11px; color: var(--muted); }
    .detail-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
    .detail-item { border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; }
    .detail-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
    .detail-value { font-size: 15px; font-weight: 600; margin-top: 4px; }
    .sched-item { border-bottom: 1px solid var(--border); padding: 12px 0; }
    .sched-item:last-child { border-bottom: 0; }
    .gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; }
    .gallery-grid img { width: 100%; height: 170px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border); }
    .field { margin-bottom: 12px; }
    .field label { display: block; font-size: 12px; font-weight: 600; color: var(--muted); margin-bottom: 4px; }
    .field input, .field select, .field textarea {
      width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--bg); color: var(--ink); font-size: 14px; font-family: inherit;
    }
    .status-msg { margin-top: 10px; font-size: 13px; font-weight: 600; }
    .pass-box { border: 2px solid var(--accent); background: var(--surface); border-radius: var(--radius); padding: 18px; margin-bottom: 18px; }
    .footer { text-align: center; margin-top: 28px; font-size: 12px; color: var(--muted); }
  </style>
</head>
<body>
  ${isPreview ? '<div class="preview-strip">Live Studio Preview — Draft Changes Not Yet Published</div>' : ''}
  <div class="wrap">
    <div class="topbar">
      <div class="cat-tag">${esc(cat.label)} · ${esc(lifecycleState)}</div>
      ${localeSwitcher}
    </div>

    ${
      guestContext
        ? `<section class="pass-box">
      <div class="cat-tag">${esc(ui.guestPassTitle)} · ${esc(guestContext.guestGroup)}</div>
      <div style="font-size:20px;font-weight:700;margin-top:4px;">${esc(guestContext.fullName)}</div>
      <div style="font-size:13px;color:var(--muted);margin-top:6px;">
        Party Limit: ${guestContext.maxPartySize}
        ${guestContext.seatingLabel ? ` · Seating: ${esc(guestContext.seatingLabel)}` : ''}
        ${guestContext.hotelInfo ? ` · Hotel: ${esc(guestContext.hotelInfo)}` : ''}
        ${guestContext.travelInfo ? ` · Travel: ${esc(guestContext.travelInfo)}` : ''}
      </div>
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('cover')
        ? `<section class="card hero">
      ${
        snapshot.coverMediaUrl
          ? `<img class="hero-img" src="${esc(safeUrl(snapshot.coverMediaUrl))}" alt="${esc(title)}" style="object-position:${snapshot.coverFocalX}% ${snapshot.coverFocalY}%" />`
          : ''
      }
      ${hostName ? `<div class="cat-tag">${esc(hostName)}</div>` : ''}
      <h1>${esc(title)}</h1>
      ${subtitle ? `<p class="subtitle">${esc(subtitle)}</p>` : ''}
      ${motifDivider}
      ${formattedDate ? `<div class="date-line">${esc(formattedDate)}</div>` : ''}
      ${snapshot.venueName ? `<div style="font-size:14px;color:var(--muted);">${esc(snapshot.venueName)}</div>` : ''}
      ${
        snapshot.startUtc && lifecycleState === 'UPCOMING'
          ? `<div class="countdown" id="countdown" data-target="${esc(snapshot.startUtc)}">
        <div class="cd-box"><div class="cd-num" id="cd-d">--</div><div class="cd-lbl">${esc(ui.days)}</div></div>
        <div class="cd-box"><div class="cd-num" id="cd-h">--</div><div class="cd-lbl">${esc(ui.hours)}</div></div>
        <div class="cd-box"><div class="cd-num" id="cd-m">--</div><div class="cd-lbl">${esc(ui.mins)}</div></div>
        <div class="cd-box"><div class="cd-num" id="cd-s">--</div><div class="cd-lbl">${esc(ui.secs)}</div></div>
      </div>`
          : ''
      }
      <div class="actions">
        ${!isPreview ? `<a class="btn btn-primary" href="#rsvp">${esc(ui.rsvpTitle)}</a>` : ''}
        ${!isPreview && snapshot.startUtc ? `<a class="btn" href="/api/v1/public/events/${encodeURIComponent(snapshot.slug)}/calendar.ics?locale=${encodeURIComponent(locDef.code)}">${esc(ui.saveCalendar)}</a>` : ''}
        ${safeUrl(snapshot.venueMapsUrl) ? `<a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(snapshot.venueMapsUrl))}">${esc(ui.directions)}</a>` : ''}
        <a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(whatsappShareUrl)}">${esc(ui.shareWhatsApp)}</a>
      </div>
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('intro') && (welcomeMessage || description)
        ? `<section class="card">
      ${welcomeMessage ? `<p style="font-size:17px;font-weight:500;margin-top:0;">${esc(welcomeMessage)}</p>` : ''}
      ${description ? `<p style="margin-bottom:0;color:var(--muted);white-space:pre-line;">${esc(description)}</p>` : ''}
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('details') && categoryDetailCards
        ? `<section class="card"><div class="detail-grid">${categoryDetailCards}</div></section>`
        : ''
    }

    ${
      enabledSectionSet.has('schedule') && visibleSchedule.length > 0
        ? `<section class="card">
      <h2>${esc(ui.scheduleTitle)}</h2>
      ${visibleSchedule
        .map((s) => {
          const sTitle = t(`sched.${s.id}.title`, s.titleEn);
          const sDesc = t(`sched.${s.id}.description`, s.descriptionEn);
          const sDress = t(`sched.${s.id}.dressCode`, s.dressCodeEn);
          const sDate = s.startUtc
            ? new Intl.DateTimeFormat(locDef.bcp47, { dateStyle: 'medium', timeStyle: 'short', timeZone: snapshot.displayTimezone }).format(new Date(s.startUtc))
            : '';
          return `<div class="sched-item">
            <div style="font-weight:700;font-size:16px;">${esc(sTitle)}</div>
            <div style="font-size:13px;color:var(--muted);margin-top:2px;">${esc([sDate, s.venueName, sDress].filter(Boolean).join(' · '))}</div>
            ${sDesc ? `<p style="margin:6px 0 0;font-size:14px;">${esc(sDesc)}</p>` : ''}
          </div>`;
        })
        .join('')}
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('participants') && snapshot.participants.length > 0
        ? `<section class="card">
      <h2>${esc(ui.participantsTitle)}</h2>
      <div class="detail-grid">
        ${snapshot.participants
          .map(
            (p) => `<div class="detail-item">
          <div class="detail-label">${esc(p.roleType)}</div>
          <div class="detail-value">${esc(p.name)}</div>
          ${p.designationEn ? `<div style="font-size:13px;color:var(--muted);">${esc(t(`part.${p.id}.designation`, p.designationEn))}</div>` : ''}
          ${p.bioEn ? `<p style="font-size:13px;margin:6px 0 0;">${esc(t(`part.${p.id}.bio`, p.bioEn))}</p>` : ''}
        </div>`
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('venue') && (snapshot.venueName || snapshot.venueAddress)
        ? `<section class="card">
      <h2>${esc(ui.venueTitle)}</h2>
      ${snapshot.venueName ? `<div style="font-size:17px;font-weight:700;">${esc(snapshot.venueName)}</div>` : ''}
      ${snapshot.venueAddress ? `<p style="color:var(--muted);margin:6px 0 12px;">${esc(snapshot.venueAddress)}</p>` : ''}
      ${safeUrl(snapshot.venueMapsUrl) ? `<a class="btn btn-primary" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(snapshot.venueMapsUrl))}">${esc(ui.directions)}</a>` : ''}
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('gallery') && snapshot.gallery.length > 0
        ? `<section class="card">
      <h2>${esc(ui.galleryTitle)}</h2>
      <div class="gallery-grid">
        ${snapshot.gallery
          .filter((g) => g.mimeType.startsWith('image/'))
          .map(
            (g) =>
              `<img src="${esc(safeUrl(g.url))}" alt="${esc(t(`media.${g.id}.caption`, g.captionEn || title))}" loading="lazy" style="object-position:${g.focalX}% ${g.focalY}%" />`
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('rsvp') && !isPreview
        ? `<section class="card" id="rsvp">
      <h2>${esc(ui.rsvpTitle)}</h2>
      ${
        remainingCapacity != null
          ? `<div style="font-size:13px;color:var(--secondary);margin-bottom:12px;font-weight:600;">${
              remainingCapacity > 0 ? `${remainingCapacity} ${esc(ui.seatsLeft)}` : esc(ui.capacityFull)
            }</div>`
          : ''
      }
      <form id="rsvp-form">
        <div class="field"><label>${esc(ui.fullName)}</label><input name="guestName" required value="${esc(guestContext?.fullName || '')}" /></div>
        ${
          cat.rsvpMode === 'CORPORATE_REGISTRATION'
            ? `<div class="field"><label>${esc(ui.company)}</label><input name="company" required /></div>
        <div class="field"><label>${esc(ui.designation)}</label><input name="designation" /></div>
        <div class="field"><label>${esc(ui.email)}</label><input name="email" type="email" required /></div>`
            : ''
        }
        ${
          cat.rsvpMode === 'ENTERTAINMENT_TICKETS' && snapshot.ticketTypes.length > 0
            ? `<div class="field"><label>Ticket Category</label><select name="ticketTypeId">${snapshot.ticketTypes
                .map(
                  (tt) =>
                    `<option value="${esc(tt.id)}">${esc(tt.name)} — ${
                      tt.priceMinorUnits === 0 ? 'Free' : `${esc(tt.currency)} ${(tt.priceMinorUnits / 100).toFixed(2)}`
                    } (${Math.max(0, tt.capacity - tt.soldCount)} left)</option>`
                )
                .join('')}</select></div>`
            : ''
        }
        <div class="field">
          <label>Status</label>
          <select name="attendanceStatus">
            <option value="ATTENDING">${esc(ui.attending)}</option>
            <option value="MAYBE">${esc(ui.maybe)}</option>
            <option value="DECLINED">${esc(ui.declined)}</option>
          </select>
        </div>
        <div class="field"><label>${esc(ui.guestsCount)}</label><input name="attendeeCount" type="number" min="1" max="${guestContext?.maxPartySize || 15}" value="1" /></div>
        <div class="field"><label>${esc(ui.dietary)}</label><input name="dietaryPreferences" /></div>
        <div class="field"><label>${esc(ui.message)}</label><textarea name="personalMessage" rows="2"></textarea></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">${esc(ui.submitRsvp)}</button>
        <div id="rsvp-status" class="status-msg" role="status"></div>
      </form>
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('messages') && snapshot.allowGuestMessages && !isPreview
        ? `<section class="card" id="messages">
      <h2>${esc(ui.guestbookTitle)}</h2>
      <form id="wish-form" style="margin-bottom:16px;">
        <div class="field"><label>${esc(ui.fullName)}</label><input name="authorName" required /></div>
        <div class="field"><label>${esc(ui.message)}</label><textarea name="message" rows="2" required></textarea></div>
        <button type="submit" class="btn">${esc(ui.sendWish)}</button>
        <div id="wish-status" class="status-msg" role="status"></div>
      </form>
      ${approvedMessages
        .map(
          (m) => `<div class="sched-item">
        <div style="font-weight:700;font-size:14px;">${esc(m.authorName)}</div>
        <p style="margin:4px 0 0;font-size:14px;color:var(--muted);">${esc(m.message)}</p>
      </div>`
        )
        .join('')}
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('concierge') && snapshot.allowConcierge && !isPreview
        ? `<section class="card" id="concierge">
      <h2>${esc(ui.conciergeTitle)}</h2>
      <form id="concierge-form" style="display:flex;gap:8px;">
        <input id="concierge-q" style="flex:1;padding:10px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--ink);" placeholder="${esc(ui.conciergePlaceholder)}" required />
        <button type="submit" class="btn btn-primary">${esc(ui.conciergeAsk)}</button>
      </form>
      <div id="concierge-ans" style="margin-top:12px;font-size:14px;color:var(--muted);white-space:pre-line;"></div>
    </section>`
        : ''
    }

    ${
      enabledSectionSet.has('contact') && (thankYouMessage || (snapshot.contactPhoneApproved && snapshot.contactPhoneE164) || snapshot.contactEmail)
        ? `<section class="card" style="text-align:center;">
      ${thankYouMessage ? `<p style="font-size:15px;margin-top:0;">${esc(thankYouMessage)}</p>` : ''}
      ${
        snapshot.contactPhoneApproved && snapshot.contactPhoneE164
          ? `<div style="font-size:14px;font-weight:600;">${esc(snapshot.contactLabel || 'Host Contact')}: <a href="tel:${esc(snapshot.contactPhoneE164)}" style="color:var(--primary);">${esc(snapshot.contactPhoneE164)}</a></div>`
          : ''
      }
      ${snapshot.contactEmail ? `<div style="font-size:13px;color:var(--muted);margin-top:4px;">${esc(snapshot.contactEmail)}</div>` : ''}
    </section>`
        : ''
    }

    <footer class="footer">${esc(ui.poweredBy)}</footer>
  </div>

  ${
    snapshot.backgroundAudioUrl
      ? `<audio id="bg-audio" src="${esc(safeUrl(snapshot.backgroundAudioUrl))}" loop preload="none"></audio>
  <button type="button" id="audio-toggle" class="audio-bar" aria-pressed="false" aria-label="Play invitation music">Play Music</button>`
      : ''
  }

  <script>
    (function(){
      if (${JSON.stringify(Boolean(snapshot.reducedMotion))}) {
        document.body.setAttribute('data-reduced-motion', 'true');
      }
      var audioEl = document.getElementById('bg-audio');
      var audioBtn = document.getElementById('audio-toggle');
      if (audioEl && audioBtn) {
        audioBtn.addEventListener('click', function(){
          if (audioEl.paused) {
            audioEl.play().then(function(){
              audioBtn.textContent = 'Mute Music';
              audioBtn.setAttribute('aria-pressed', 'true');
            }).catch(function(){});
          } else {
            audioEl.pause();
            audioBtn.textContent = 'Play Music';
            audioBtn.setAttribute('aria-pressed', 'false');
          }
        });
      }
      var cd = document.getElementById('countdown');
      if (cd) {
        var target = new Date(cd.getAttribute('data-target')).getTime();
        function tick(){
          var diff = Math.max(0, target - Date.now());
          document.getElementById('cd-d').textContent = Math.floor(diff / 86400000);
          document.getElementById('cd-h').textContent = Math.floor((diff % 86400000) / 3600000);
          document.getElementById('cd-m').textContent = Math.floor((diff % 3600000) / 60000);
          document.getElementById('cd-s').textContent = Math.floor((diff % 60000) / 1000);
        }
        tick(); setInterval(tick, 1000);
      }

      var slug = ${JSON.stringify(snapshot.slug)};
      var locale = ${JSON.stringify(locDef.code)};

      var rsvpForm = document.getElementById('rsvp-form');
      if (rsvpForm) {
        rsvpForm.addEventListener('submit', async function(e){
          e.preventDefault();
          var fd = new FormData(rsvpForm);
          var payload = Object.fromEntries(fd.entries());
          payload.attendeeCount = Number(payload.attendeeCount || 1);
          payload.submittedLocale = locale;
          var st = document.getElementById('rsvp-status');
          st.textContent = '...';
          var res = await fetch('/api/v1/public/events/' + encodeURIComponent(slug) + '/rsvp', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
          });
          var j = await res.json();
          if (res.ok && j.ok) {
            st.style.color = '#10B981';
            st.textContent = ${JSON.stringify(ui.rsvpSuccess)} + (j.data && j.data.checkInToken ? ' · Pass Code: ' + j.data.checkInToken.slice(0, 10) : '');
            rsvpForm.reset();
            try {
              var rawConsent = window.localStorage && window.localStorage.getItem('starvnt_consent_v1');
              var consentObj = rawConsent ? JSON.parse(rawConsent) : null;
              var safeMeta = {
                brand: 'StarVnt Entertainment',
                event_category: ${JSON.stringify(snapshot.categoryKey)},
                locale: locale,
                rsvp_mode: ${JSON.stringify(cat.rsvpMode)},
                visibility: ${JSON.stringify(snapshot.visibility)},
                page_path: ${JSON.stringify(snapshot.visibility === 'PUBLIC' ? `/e/${snapshot.slug}` : '/invitation/[private]')}
              };
              if (consentObj && consentObj.analytics && Array.isArray(window.dataLayer)) {
                window.dataLayer.push(Object.assign({ event: 'rsvp_completed' }, safeMeta));
              }
              if (consentObj && consentObj.marketing && typeof window.fbq === 'function') {
                window.fbq('trackCustom', 'RSVPCompleted', safeMeta);
              }
            } catch (_e) {}
          } else {
            st.style.color = '#EF4444';
            st.textContent = (j.error && j.error.message) || 'Submission failed.';
          }
        });
      }

      var wishForm = document.getElementById('wish-form');
      if (wishForm) {
        wishForm.addEventListener('submit', async function(e){
          e.preventDefault();
          var fd = new FormData(wishForm);
          var payload = Object.fromEntries(fd.entries());
          payload.locale = locale;
          var st = document.getElementById('wish-status');
          var res = await fetch('/api/v1/public/events/' + encodeURIComponent(slug) + '/messages', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
          });
          var j = await res.json();
          if (res.ok && j.ok) {
            st.style.color = '#10B981';
            st.textContent = ${JSON.stringify(ui.wishSuccess)};
            wishForm.reset();
          } else {
            st.style.color = '#EF4444';
            st.textContent = (j.error && j.error.message) || 'Failed to send.';
          }
        });
      }

      var cForm = document.getElementById('concierge-form');
      if (cForm) {
        cForm.addEventListener('submit', async function(e){
          e.preventDefault();
          var q = document.getElementById('concierge-q').value;
          var ans = document.getElementById('concierge-ans');
          ans.textContent = '...';
          var res = await fetch('/api/v1/public/events/' + encodeURIComponent(slug) + '/concierge', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q, locale: locale })
          });
          var j = await res.json();
          ans.textContent = (res.ok && j.ok && j.data) ? j.data.answer : ((j.error && j.error.message) || 'Concierge unavailable.');
        });
      }
    })();
  </script>
</body>
</html>`;
}
