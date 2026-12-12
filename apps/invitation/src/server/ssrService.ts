import type {
  Wedding,
  WeddingTheme,
  WeddingEvent,
  MediaAsset,
  LoveStory,
  Blessing,
  GuestUpload,
} from '@prisma/client';
import { safeJsonParse } from './validationService.ts';
import type { ThemePalette } from './themes.ts';

export type FullPublicWedding = Wedding & {
  theme: WeddingTheme;
  events: WeddingEvent[];
  mediaAssets: MediaAsset[];
  loveStories: (LoveStory & { mediaAsset: MediaAsset | null })[];
  blessings: Blessing[];
  guestUploads: (GuestUpload & { mediaAsset: MediaAsset })[];
};

export function escapeHtml(str: string | null | undefined): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeSerializeJson(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const DEFAULT_PALETTE: ThemePalette = {
  bg: '#FAF6EE',
  bgOuter: '#ECE3D3',
  surface: '#FFFDF8',
  surfaceAlt: '#F4ECDC',
  ink: '#2A0F18',
  inkMuted: '#6A4A52',
  accent: '#4E1122',
  accentInk: '#FFFDF8',
  gold: '#C9A24B',
  border: 'rgba(201, 162, 75, 0.42)',
};

export function buildPublicWeddingData(wedding: FullPublicWedding, baseUrl: string) {
  const palette = safeJsonParse<ThemePalette>(wedding.theme.paletteJson, DEFAULT_PALETTE);
  const publicAssets = wedding.mediaAssets.filter((m) => !m.isPrivate);
  const assetById = new Map(publicAssets.map((m) => [m.id, m]));

  const mapAsset = (a?: MediaAsset | null) =>
    a && !a.isPrivate
      ? {
          id: a.id,
          url: a.url,
          mimeType: a.mimeType,
          category: a.category,
          focalX: a.focalX,
          focalY: a.focalY,
          captionBn: a.captionBn,
          captionEn: a.captionEn,
        }
      : null;

  const bridePhoto = mapAsset(wedding.bridePhotoId ? assetById.get(wedding.bridePhotoId) : null);
  const groomPhoto = mapAsset(wedding.groomPhotoId ? assetById.get(wedding.groomPhotoId) : null);
  const couplePhoto = mapAsset(wedding.couplePhotoId ? assetById.get(wedding.couplePhotoId) : null);
  const coverVideo = mapAsset(wedding.coverVideoId ? assetById.get(wedding.coverVideoId) : null);
  const backgroundMusic = mapAsset(wedding.backgroundMusicId ? assetById.get(wedding.backgroundMusicId) : null);

  const galleryAssets = publicAssets
    .filter((a) => ['GALLERY', 'PRE_WEDDING', 'FAMILY'].includes(a.category) && a.mimeType.startsWith('image/'))
    .map((a) => mapAsset(a)!);

  const approvedGuestPhotos = wedding.guestUploads
    .filter((u) => u.status === 'APPROVED' && u.mediaAsset && !u.mediaAsset.isPrivate)
    .map((u) => ({
      id: u.id,
      uploaderName: u.uploaderName,
      caption: u.caption,
      url: u.mediaAsset.url,
      focalX: u.mediaAsset.focalX,
      focalY: u.mediaAsset.focalY,
    }));

  const brideBn = wedding.brideNameBn || wedding.brideNameEn;
  const groomBn = wedding.groomNameBn || wedding.groomNameEn;
  const brideEn = wedding.brideNameEn || wedding.brideNameBn;
  const groomEn = wedding.groomNameEn || wedding.groomNameBn;

  const coupleTitleBn = [groomBn, brideBn].filter(Boolean).join(' ও ');
  const coupleTitleEn = [groomEn, brideEn].filter(Boolean).join(' & ');

  let formattedDateBn = '';
  let formattedDateEn = '';
  if (wedding.weddingDateUtc) {
    try {
      formattedDateBn = new Intl.DateTimeFormat('bn-IN', {
        timeZone: wedding.displayTimezone || 'Asia/Kolkata',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(wedding.weddingDateUtc);
      formattedDateEn = new Intl.DateTimeFormat('en-IN', {
        timeZone: wedding.displayTimezone || 'Asia/Kolkata',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(wedding.weddingDateUtc);
    } catch {
      formattedDateEn = wedding.weddingDateUtc.toUTCString();
      formattedDateBn = formattedDateEn;
    }
  }

  const ogTitle =
    wedding.defaultLanguage === 'en'
      ? `${coupleTitleEn || 'Wedding Invitation'} — STARVNT Wedding Storybook`
      : `শুভ বিবাহ — ${coupleTitleBn || coupleTitleEn || 'বিবাহ আমন্ত্রণ'}`;

  const ogParts = [
    formattedDateBn || formattedDateEn,
    wedding.venueNameBn || wedding.venueNameEn,
    wedding.invitationMessageBn || wedding.invitationMessageEn,
  ].filter(Boolean);
  const ogDescription = ogParts.join(' · ').slice(0, 160) || 'পরিকল্পনা ও ডিজিটাল অভিজ্ঞতায় — StarVnt Entertainment';

  const coverUrl = couplePhoto?.url || bridePhoto?.url || groomPhoto?.url || '';
  const ogImageUrl = coverUrl
    ? coverUrl.startsWith('/')
      ? `${baseUrl.replace(/\/$/, '')}${coverUrl}`
      : coverUrl
    : '';

  const canonicalUrl = `${baseUrl.replace(/\/$/, '')}/${wedding.slug}`;

  return {
    slug: wedding.slug,
    status: wedding.status,
    defaultLanguage: wedding.defaultLanguage === 'en' ? 'en' : 'bn',
    allowEnglishToggle: wedding.allowEnglishToggle,
    theme: {
      key: wedding.theme.key,
      nameBn: wedding.theme.nameBn,
      nameEn: wedding.theme.nameEn,
      motifStyle: wedding.theme.motifStyle,
      palette,
    },
    couple: {
      brideNameBn: wedding.brideNameBn,
      brideNameEn: wedding.brideNameEn,
      brideParentsBn: wedding.brideParentsBn,
      brideParentsEn: wedding.brideParentsEn,
      brideBioBn: wedding.brideBioBn,
      brideBioEn: wedding.brideBioEn,
      bridePhoto,
      groomNameBn: wedding.groomNameBn,
      groomNameEn: wedding.groomNameEn,
      groomParentsBn: wedding.groomParentsBn,
      groomParentsEn: wedding.groomParentsEn,
      groomBioBn: wedding.groomBioBn,
      groomBioEn: wedding.groomBioEn,
      groomPhoto,
      couplePhoto,
      coverVideo,
      backgroundMusic,
      familyInfoBn: wedding.familyInfoBn,
      familyInfoEn: wedding.familyInfoEn,
      invitationMessageBn: wedding.invitationMessageBn,
      invitationMessageEn: wedding.invitationMessageEn,
      blessingsVerseBn: wedding.blessingsVerseBn,
      blessingsVerseEn: wedding.blessingsVerseEn,
      thankYouMessageBn: wedding.thankYouMessageBn,
      thankYouMessageEn: wedding.thankYouMessageEn,
    },
    schedule: {
      weddingDateISO: wedding.weddingDateUtc ? wedding.weddingDateUtc.toISOString() : null,
      weddingEndISO: wedding.weddingEndUtc ? wedding.weddingEndUtc.toISOString() : null,
      displayTimezone: wedding.displayTimezone || 'Asia/Kolkata',
      lagnaTextBn: wedding.lagnaTextBn,
      lagnaTextEn: wedding.lagnaTextEn,
      formattedDateBn,
      formattedDateEn,
    },
    venue: {
      nameBn: wedding.venueNameBn,
      nameEn: wedding.venueNameEn,
      addressBn: wedding.venueAddressBn,
      addressEn: wedding.venueAddressEn,
      mapsUrl: wedding.venueMapsUrl,
      receptionDetailsBn: wedding.receptionDetailsBn,
      receptionDetailsEn: wedding.receptionDetailsEn,
    },
    contact: {
      labelBn: wedding.familyContactLabelBn,
      labelEn: wedding.familyContactLabelEn,
      phoneE164: wedding.familyPhoneApproved && wedding.familyPhoneE164 ? wedding.familyPhoneE164 : null,
      whatsappEnabled: Boolean(wedding.whatsappRsvpEnabled && wedding.familyPhoneApproved && wedding.familyPhoneE164),
    },
    ceremonies: wedding.events
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((e) => ({
        id: e.id,
        ceremonyType: e.ceremonyType,
        titleBn: e.titleBn,
        titleEn: e.titleEn,
        eventDateISO: e.eventDateUtc ? e.eventDateUtc.toISOString() : null,
        endDateISO: e.endDateUtc ? e.endDateUtc.toISOString() : null,
        venueNameBn: e.venueNameBn,
        venueNameEn: e.venueNameEn,
        venueAddressBn: e.venueAddressBn,
        venueAddressEn: e.venueAddressEn,
        dressCodeBn: e.dressCodeBn,
        dressCodeEn: e.dressCodeEn,
        mapsUrl: e.mapsUrl,
      })),
    loveStories: wedding.loveStories
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({
        id: s.id,
        titleBn: s.titleBn,
        titleEn: s.titleEn,
        dateLabelBn: s.dateLabelBn,
        dateLabelEn: s.dateLabelEn,
        storyBn: s.storyBn,
        storyEn: s.storyEn,
        photo: mapAsset(s.mediaAsset),
      })),
    gallery: galleryAssets,
    approvedGuestPhotos,
    blessings: wedding.blessings
      .filter((b) => b.status === 'APPROVED')
      .map((b) => ({
        id: b.id,
        authorName: b.authorName,
        relation: b.relation,
        message: b.message,
        createdAt: b.createdAt.toISOString(),
      })),
    features: {
      allowGuestUploads: wedding.allowGuestUploads,
      allowBlessings: wedding.allowBlessings,
    },
    og: {
      title: ogTitle,
      description: ogDescription,
      imageUrl: ogImageUrl,
      canonicalUrl,
      coupleTitleBn,
      coupleTitleEn,
    },
  };
}

export function renderWeddingPasswordGateHtml(slug: string, ogTitle: string, baseUrl: string): string {
  const canonical = `${baseUrl.replace(/\/$/, '')}/${slug}`;
  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(ogTitle)}</title>
  <meta property="og:title" content="${escapeHtml(ogTitle)}" />
  <meta property="og:description" content="ব্যক্তিগত বিবাহ আমন্ত্রণপত্র — প্রবেশের জন্য পাসওয়ার্ড দিন।" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:#0C0B0A;color:#FAF6EE;font-family:-apple-system,BlinkMacSystemFont,"Hind Siliguri",system-ui,sans-serif;}
    .box{width:100%;max-width:400px;background:#161412;border:1px solid rgba(201,162,75,0.45);border-radius:16px;padding:28px 22px;text-align:center;}
    h1{margin:0 0 8px;font-family:Georgia,"Noto Serif Bengali",serif;font-size:26px;color:#FAF6EE;}
    p{margin:0 0 18px;font-size:14px;color:#C9BFA9;line-height:1.6;}
    input{width:100%;box-sizing:border-box;min-height:46px;padding:10px 14px;border-radius:10px;border:1px solid rgba(201,162,75,0.4);background:#0C0B0A;color:#FAF6EE;font-size:15px;margin-bottom:12px;}
    button{width:100%;min-height:46px;border:0;border-radius:10px;background:#C9A24B;color:#0C0B0A;font-weight:700;font-size:14px;cursor:pointer;}
    .err{color:#FCA5A5;font-size:13px;margin-top:10px;}
  </style>
</head>
<body>
  <div class="box">
    <p style="font-size:12px;color:#C9A24B;letter-spacing:0.08em;margin-bottom:6px;">STARVNT WEDDING STORYBOOK</p>
    <h1>ব্যক্তিগত আমন্ত্রণপত্র</h1>
    <p>এই বিবাহের ওয়েবসাইটটি পাসওয়ার্ড সুরক্ষিত। প্রবেশ করতে পরিবারের দেওয়া পাসওয়ার্ড লিখুন।</p>
    <form id="unlock-form">
      <input type="password" id="pwd" required placeholder="পাসওয়ার্ড লিখুন / Enter password" autocomplete="off" />
      <button type="submit">আমন্ত্রণপত্র খুলুন / Unlock</button>
      <div id="err" class="err" role="alert"></div>
    </form>
  </div>
  <script>
    document.getElementById("unlock-form").addEventListener("submit", async function(e){
      e.preventDefault();
      var err = document.getElementById("err");
      err.textContent = "";
      var res = await fetch("/api/public/weddings/" + encodeURIComponent(${safeSerializeJson(slug)}) + "/unlock", {
        method: "POST",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({ password: document.getElementById("pwd").value })
      });
      var j = await res.json();
      if(res.ok && j.ok){ window.location.reload(); }
      else { err.textContent = (j.error && j.error.message) || "পাসওয়ার্ড সঠিক নয়।"; }
    });
  </script>
</body>
</html>`;
}

export function renderLiveWeddingSsrHtml(data: ReturnType<typeof buildPublicWeddingData>, isPreview = false): string {
  const p = data.theme.palette;
  const og = data.og;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(data.defaultLanguage)}" data-motif="${escapeHtml(data.theme.motifStyle)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>${escapeHtml(og.title)}</title>
  <meta name="description" content="${escapeHtml(og.description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(og.title)}" />
  <meta property="og:description" content="${escapeHtml(og.description)}" />
  ${og.imageUrl ? `<meta property="og:image" content="${escapeHtml(og.imageUrl)}" />` : ''}
  <meta property="og:url" content="${escapeHtml(og.canonicalUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(og.title)}" />
  <meta name="twitter:description" content="${escapeHtml(og.description)}" />
  ${og.imageUrl ? `<meta name="twitter:image" content="${escapeHtml(og.imageUrl)}" />` : ''}
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: ${escapeHtml(p.bg)};
      --bg-outer: ${escapeHtml(p.bgOuter)};
      --surface: ${escapeHtml(p.surface)};
      --surface-alt: ${escapeHtml(p.surfaceAlt)};
      --ink: ${escapeHtml(p.ink)};
      --ink-muted: ${escapeHtml(p.inkMuted)};
      --accent: ${escapeHtml(p.accent)};
      --accent-ink: ${escapeHtml(p.accentInk)};
      --gold: ${escapeHtml(p.gold)};
      --border: ${escapeHtml(p.border)};
      --font-display: "Noto Serif Bengali", "Cormorant Garamond", Georgia, serif;
      --font-body: "Hind Siliguri", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      --radius: 16px;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0; padding: 0;
      background: var(--bg-outer); color: var(--ink);
      font-family: var(--font-body); font-size: 15.5px; line-height: 1.7;
      overflow-x: hidden; min-height: 100vh;
    }
    .shell {
      width: 100%; max-width: 520px; margin: 0 auto; min-height: 100vh;
      background: var(--bg); position: relative;
      box-shadow: 0 20px 50px rgba(0,0,0,0.14);
      padding-bottom: calc(84px + env(safe-area-inset-bottom, 0px));
    }
    @media (min-width: 560px) {
      body { padding: 20px 14px; }
      .shell { border-radius: 22px; border: 1px solid var(--border); overflow: hidden; }
    }
    .preview-ribbon {
      background: #0C0B0A; color: #C9A24B; text-align: center;
      font-size: 12px; font-weight: 600; padding: 8px 12px; border-bottom: 1px solid rgba(201,162,75,0.35);
    }
    .topbar {
      position: sticky; top: 0; z-index: 30; height: 52px; padding: 0 14px;
      background: color-mix(in srgb, var(--bg) 92%, transparent);
      backdrop-filter: blur(10px); border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
    }
    .topbar-title {
      font-family: var(--font-display); font-weight: 700; font-size: 15px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .topbar-controls { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .pill-toggle {
      display: inline-flex; border: 1px solid var(--border); border-radius: 8px;
      background: var(--surface-alt); padding: 2px;
    }
    .pill-toggle button {
      border: 0; background: transparent; color: var(--ink-muted); font-size: 12px;
      font-weight: 600; min-height: 34px; padding: 4px 9px; border-radius: 6px; cursor: pointer;
    }
    .pill-toggle button[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); }
    .music-btn {
      min-height: 38px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--surface); color: var(--ink); font-size: 12px; font-weight: 600; cursor: pointer;
    }
    main { padding: 18px 16px 28px; display: grid; gap: 22px; }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius); padding: 24px 18px; position: relative;
    }
    .card::after {
      content: ""; position: absolute; inset: 6px;
      border: 1px solid color-mix(in srgb, var(--gold) 28%, transparent);
      border-radius: calc(var(--radius) - 5px); pointer-events: none;
    }
    .kicker {
      margin: 0 0 6px; font-size: 12.5px; font-weight: 600;
      color: var(--gold); letter-spacing: 0.04em;
    }
    h1, h2, h3 { font-family: var(--font-display); margin: 0; color: var(--ink); line-height: 1.25; text-wrap: balance; }
    .hero-title { font-size: clamp(28px, 8vw, 42px); margin: 8px 0 10px; }
    .sec-title { font-size: 24px; margin-bottom: 12px; }
    .muted { color: var(--ink-muted); }
    .center { text-align: center; }
    .alpana-corner { position: absolute; width: 54px; height: 54px; color: var(--gold); opacity: 0.72; pointer-events: none; }
    .c-tl { top: 8px; left: 8px; }
    .c-tr { top: 8px; right: 8px; transform: scaleX(-1); }
    .c-bl { bottom: 8px; left: 8px; transform: scaleY(-1); }
    .c-br { bottom: 8px; right: 8px; transform: scale(-1); }
    .photo-frame {
      width: 100%; aspect-ratio: 4 / 3; border-radius: 12px; overflow: hidden;
      border: 1px solid var(--border); margin: 14px 0; background: var(--surface-alt);
    }
    .photo-frame img, .portrait-img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .portrait-grid { display: grid; gap: 16px; }
    @media (min-width: 440px) { .portrait-grid.two-col { grid-template-columns: 1fr 1fr; } }
    .portrait-card {
      background: var(--surface-alt); border: 1px solid var(--border);
      border-radius: 12px; padding: 14px; text-align: center;
    }
    .portrait-box {
      width: 112px; height: 112px; margin: 0 auto 10px; border-radius: 999px;
      overflow: hidden; border: 2px solid var(--gold);
    }
    .book-cover {
      margin-top: 16px; padding: 18px 14px; border-radius: 12px;
      background: var(--surface-alt); border: 1px dashed var(--gold);
      transition: transform 0.35s ease, opacity 0.35s ease;
    }
    .btn-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      min-height: 46px; padding: 10px 16px; border-radius: 10px; font-size: 14px;
      font-weight: 600; text-decoration: none; cursor: pointer; border: 1px solid transparent;
      flex: 1 1 140px; text-align: center;
    }
    .btn-primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
    .btn-secondary { background: var(--surface-alt); color: var(--ink); border-color: var(--border); }
    .countdown-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 14px 0; }
    .cd-box { background: var(--surface-alt); border: 1px solid var(--border); border-radius: 10px; padding: 10px 6px; text-align: center; }
    .cd-num { display: block; font-size: 22px; font-weight: 700; color: var(--accent); font-variant-numeric: tabular-nums; }
    .cd-lbl { font-size: 11.5px; color: var(--ink-muted); }
    .timeline { display: grid; gap: 14px; }
    .ceremony-item, .story-item, .wish-item {
      background: var(--surface-alt); border: 1px solid var(--border);
      border-radius: 12px; padding: 14px; display: grid; gap: 6px;
    }
    .gallery-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
    .gallery-tile {
      border: 1px solid var(--border); border-radius: 10px; overflow: hidden;
      padding: 0; background: var(--surface-alt); cursor: pointer; aspect-ratio: 4/3;
    }
    .gallery-tile img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .form-grid { display: grid; gap: 12px; margin-top: 12px; }
    .field-lbl { display: block; font-size: 13px; font-weight: 600; margin-bottom: 4px; }
    .input, .select, .textarea {
      width: 100%; min-height: 44px; padding: 10px 12px; border-radius: 10px;
      border: 1px solid var(--border); background: var(--bg); color: var(--ink); font-size: 14.5px; font-family: inherit;
    }
    .check-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .check-chip {
      display: inline-flex; align-items: center; gap: 6px; padding: 7px 10px;
      border-radius: 8px; border: 1px solid var(--border); background: var(--surface-alt); font-size: 13px; cursor: pointer;
    }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
    .dock {
      position: fixed; left: 50%; bottom: 0; transform: translateX(-50%);
      width: 100%; max-width: 520px; z-index: 35;
      background: color-mix(in srgb, var(--surface) 94%, transparent);
      backdrop-filter: blur(12px); border-top: 1px solid var(--border);
      padding: 6px 10px calc(6px + env(safe-area-inset-bottom, 0px));
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;
    }
    .dock a {
      min-height: 44px; display: flex; align-items: center; justify-content: center;
      text-decoration: none; color: var(--ink); font-size: 12px; font-weight: 600; border-radius: 8px;
    }
    .dock a.primary { background: var(--accent); color: var(--accent-ink); }
    .toast {
      position: fixed; left: 50%; bottom: 72px; transform: translateX(-50%); z-index: 50;
      background: #0C0B0A; color: #FAF6EE; padding: 10px 16px; border-radius: 999px; font-size: 13px;
    }
    .toast[hidden], .lightbox[hidden] { display: none; }
    .lightbox {
      position: fixed; inset: 0; z-index: 60; background: rgba(12,11,10,0.9);
      display: flex; align-items: center; justify-content: center; padding: 18px;
    }
    .lightbox-box { max-width: 460px; width: 100%; background: var(--surface); border-radius: 14px; padding: 12px; display: grid; gap: 10px; }
    .lightbox-box img { width: 100%; max-height: 68vh; object-fit: contain; border-radius: 8px; }
    footer.brand-footer { text-align: center; padding: 20px 16px 26px; font-size: 13px; color: var(--ink-muted); }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
    }
  </style>
</head>
<body>
  <noscript>
    <div style="max-width:480px;margin:24px auto;padding:24px;background:#FAF6EE;color:#2A0F18;border:1px solid #C9A24B;border-radius:12px;font-family:Georgia,serif;">
      <h1>${escapeHtml(og.title)}</h1>
      ${data.schedule.formattedDateBn ? `<p><strong>তারিখ:</strong> ${escapeHtml(data.schedule.formattedDateBn)}</p>` : ''}
      ${data.venue.nameBn || data.venue.nameEn ? `<p><strong>স্থান:</strong> ${escapeHtml(data.venue.nameBn || data.venue.nameEn)} — ${escapeHtml(data.venue.addressBn || data.venue.addressEn)}</p>` : ''}
      ${data.contact.phoneE164 ? `<p><strong>যোগাযোগ:</strong> <a href="tel:${escapeHtml(data.contact.phoneE164)}">${escapeHtml(data.contact.phoneE164)}</a></p>` : ''}
      <p style="font-size:12px;color:#6A4A52;">পরিকল্পনা ও ডিজিটাল অভিজ্ঞতায় — StarVnt Entertainment</p>
    </div>
  </noscript>

  <div id="root" class="shell"></div>
  <div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
  <div id="lightbox" class="lightbox" hidden role="dialog" aria-modal="true">
    <div class="lightbox-box">
      <img id="lb-img" alt="" />
      <div id="lb-cap" style="font-size:13.5px;text-align:center;"></div>
      <button type="button" id="lb-close" class="btn btn-primary" style="flex:none;">বন্ধ করুন / Close</button>
    </div>
  </div>

  <script>
    window.__WEDDING__ = ${safeSerializeJson(data)};
    window.__IS_PREVIEW__ = ${isPreview ? 'true' : 'false'};
  </script>
  <script>
    (function(){
      "use strict";
      var W = window.__WEDDING__;
      var IS_PREVIEW = Boolean(window.__IS_PREVIEW__);
      var lang = W.defaultLanguage || "bn";
      var bookOpened = false;
      var audioEl = null;
      var musicPlaying = false;
      var cdTimer = null;
      var BN_NUMS = ["০","১","২","৩","৪","৫","৬","৭","৮","৯"];

      var STR = {
        bn: {
          coverKicker: "শুভ বিবাহ",
          openBook: "আমন্ত্রণপত্র খুলুন",
          skipBook: "সরাসরি বিবরণ দেখুন",
          coupleKicker: "পাত্র ও পাত্রীর পরিচয়",
          brideLbl: "পাত্রী", groomLbl: "পাত্র",
          storyKicker: "আমাদের ভালোবাসার গল্প",
          eventsKicker: "বিবাহের শুভ অনুষ্ঠান",
          countdownKicker: "শুভ লগ্ন ও কাউন্টডাউন",
          venueKicker: "বিবাহের ঠিকানা",
          receptionLbl: "বিবাহোত্তর সংবর্ধনা / বৌভাত",
          rsvpKicker: "আপনার উপস্থিতি আমাদের আনন্দ",
          blessingsKicker: "আশীর্বাদ ও শুভেচ্ছা",
          galleryKicker: "স্মৃতির অ্যালবাম",
          thanksKicker: "কৃতজ্ঞতা",
          days:"দিন", hours:"ঘণ্টা", mins:"মিনিট", secs:"সেকেন্ড",
          celebrationBanner: "শুভ পরিণয় সম্পন্ন হয়েছে — আমাদের স্মৃতির অ্যালবামে স্বাগতম।",
          copyAddr: "ঠিকানা কপি করুন", copiedAddr: "ঠিকানা কপি হয়েছে",
          maps: "গুগল ম্যাপে দেখুন", gcal: "গুগল ক্যালেন্ডার", ics: ".ics ক্যালেন্ডার",
          guestName: "আপনার নাম", attendance: "উপস্থিতি",
          attending: "উপস্থিত থাকব", maybe: "সম্ভবত", declined: "উপস্থিত থাকতে পারছি না",
          attendees: "মোট অতিথি সংখ্যা", ceremonies: "যে অনুষ্ঠানগুলোতে থাকবেন",
          dietary: "খাবার সংক্রান্ত বিশেষ পছন্দ (ঐচ্ছিক)", message: "ব্যক্তিগত বার্তা (ঐচ্ছিক)",
          submitRsvp: "উপস্থিতি নিশ্চিত করুন", rsvpSaved: "আপনার উপস্থিতি সাদরে গৃহীত হয়েছে। ধন্যবাদ!",
          whatsappRsvp: "হোয়াটসঅ্যাপে জানান", callFamily: "পরিবারকে কল করুন",
          wishAuthor: "আপনার নাম", wishRelation: "সম্পর্ক (ঐচ্ছিক)", wishText: "আশীর্বাদ বা শুভেচ্ছা বার্তা",
          submitWish: "শুভেচ্ছা পাঠান", wishSaved: "আপনার শুভেচ্ছা পাঠানো হয়েছে। অনুমোদনের পর প্রদর্শিত হবে।",
          uploadTitle: "অতিথিদের ছবি শেয়ার করুন", uploadName: "আপনার নাম", uploadCaption: "ছবির ক্যাপশন",
          uploadConsent: "আমি এই ছবিটি বিবাহের অ্যালবামে প্রকাশের সম্মতি দিচ্ছি।",
          uploadBtn: "ছবি আপলোড করুন", uploadSaved: "ছবি জমা হয়েছে — দম্পতির অনুমোদনের পর অ্যালবামে দেখা যাবে।",
          dockEvents:"অনুষ্ঠান", dockVenue:"ঠিকানা", dockRsvp:"উপস্থিতি", dockWishes:"শুভেচ্ছা",
          musicPlay:"সঙ্গীত চালান", musicPause:"সঙ্গীত থামান",
          brandCredit:"পরিকল্পনা ও ডিজিটাল অভিজ্ঞতায় — StarVnt Entertainment"
        },
        en: {
          coverKicker: "Shubho Bibaho",
          openBook: "Open Invitation",
          skipBook: "View details immediately",
          coupleKicker: "Meet the Couple",
          brideLbl: "The Bride", groomLbl: "The Groom",
          storyKicker: "Our Love Story",
          eventsKicker: "Wedding Ceremonies",
          countdownKicker: "Shubho Lagna & Countdown",
          venueKicker: "Wedding Venue",
          receptionLbl: "Reception / Boubhat",
          rsvpKicker: "Your Presence Is Our Joy (RSVP)",
          blessingsKicker: "Blessings & Wishes",
          galleryKicker: "Memories Album",
          thanksKicker: "With Gratitude",
          days:"Days", hours:"Hours", mins:"Mins", secs:"Secs",
          celebrationBanner: "Celebration Complete — Welcome to our Wedding Memories.",
          copyAddr: "Copy Address", copiedAddr: "Address copied",
          maps: "Open Google Maps", gcal: "Google Calendar", ics: "Download .ics",
          guestName: "Your Full Name", attendance: "Attendance",
          attending: "Attending", maybe: "Tentative", declined: "Unable to Attend",
          attendees: "Number of Attendees", ceremonies: "Selected Ceremonies",
          dietary: "Dietary Preferences (Optional)", message: "Personal Message (Optional)",
          submitRsvp: "Confirm RSVP", rsvpSaved: "Thank you! Your RSVP has been saved.",
          whatsappRsvp: "RSVP on WhatsApp", callFamily: "Call Family",
          wishAuthor: "Your Name", wishRelation: "Relation (Optional)", wishText: "Your Wedding Wish",
          submitWish: "Send Blessing", wishSaved: "Your blessing was submitted and will appear once approved by the couple.",
          uploadTitle: "Share Your Wedding Photos", uploadName: "Your Name", uploadCaption: "Caption (Optional)",
          uploadConsent: "I consent to share this photograph in the couple's wedding album.",
          uploadBtn: "Upload Photo", uploadSaved: "Photo uploaded for approval by the wedding hosts.",
          dockEvents:"Events", dockVenue:"Venue", dockRsvp:"RSVP", dockWishes:"Wishes",
          musicPlay:"Play Music", musicPause:"Pause Music",
          brandCredit:"Curated & Crafted by — StarVnt Entertainment"
        }
      };

      function esc(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }
      function s(key){ return (STR[lang] && STR[lang][key]) || STR.bn[key] || key; }
      function pick(bn, en){ return lang === "en" ? (en || bn || "") : (bn || en || ""); }
      function bnDigits(val){ return lang === "bn" ? String(val).replace(/\\d/g, function(d){ return BN_NUMS[Number(d)]; }) : String(val); }
      function safeUrl(u){ return (typeof u === "string" && /^https?:\\/\\//i.test(u.trim())) ? u.trim() : ""; }
      function toast(msg){
        var el = document.getElementById("toast");
        el.textContent = msg; el.hidden = false;
        clearTimeout(toast._t); toast._t = setTimeout(function(){ el.hidden = true; }, 3000);
      }
      function track(action){
        if(IS_PREVIEW || !W.slug) return;
        fetch("/api/public/weddings/" + encodeURIComponent(W.slug) + "/track", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body: JSON.stringify({ action: action }), keepalive: true
        }).catch(function(){});
      }

      function svgAlpana(cls){
        return '<svg class="alpana-corner '+cls+'" viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
          '<path d="M4 4 H44 M4 4 V44" stroke="currentColor" stroke-width="1.4"/>' +
          '<path d="M10 10 C20 10 28 15 32 24 C23 22 17 26 14 34 C10 25 10 17 10 10 Z" stroke="currentColor" stroke-width="1.2" fill="currentColor" fill-opacity="0.14"/>' +
          '<circle cx="17" cy="17" r="2.2" fill="currentColor"/><circle cx="30" cy="10" r="1.4" fill="currentColor"/><circle cx="10" cy="30" r="1.4" fill="currentColor"/>' +
          '</svg>';
      }
      function svgBengaliCrest(){
        return '<svg width="180" height="44" viewBox="0 0 180 44" fill="none" aria-hidden="true" style="display:block;margin:0 auto 8px;color:var(--gold)">' +
          '<path d="M12 22 Q50 4 90 22 Q130 4 168 22" stroke="currentColor" stroke-width="1.2"/>' +
          '<path d="M90 6 C96 14 98 22 90 32 C82 22 84 14 90 6 Z" stroke="currentColor" stroke-width="1.3" fill="currentColor" fill-opacity="0.16"/>' +
          '<circle cx="48" cy="14" r="3.5" fill="currentColor" fill-opacity="0.65"/>' +
          '<circle cx="132" cy="14" r="3.5" fill="currentColor" fill-opacity="0.65"/>' +
          '<path d="M74 28 C80 22 100 22 106 28" stroke="currentColor" stroke-width="1.2"/>' +
          '</svg>';
      }
      function fmtDate(iso, withTime){
        if(!iso) return "";
        try {
          var opts = withTime
            ? { timeZone: W.schedule.displayTimezone, weekday:"short", day:"numeric", month:"long", year:"numeric", hour:"numeric", minute:"2-digit" }
            : { timeZone: W.schedule.displayTimezone, weekday:"long", day:"numeric", month:"long", year:"numeric" };
          return bnDigits(new Intl.DateTimeFormat(lang === "bn" ? "bn-IN" : "en-IN", opts).format(new Date(iso)));
        } catch(_) { return iso; }
      }
      function gcalUrl(){
        if(!W.schedule.weddingDateISO) return "";
        var fmt = function(iso){ return new Date(iso).toISOString().replace(/[-:]/g,"").replace(/\\.\\d{3}/,""); };
        var start = fmt(W.schedule.weddingDateISO);
        var end = fmt(W.schedule.weddingEndISO || new Date(Date.parse(W.schedule.weddingDateISO)+14400000).toISOString());
        var title = pick(W.og.coupleTitleBn, W.og.coupleTitleEn) || "Wedding";
        var loc = [pick(W.venue.nameBn, W.venue.nameEn), pick(W.venue.addressBn, W.venue.addressEn)].filter(Boolean).join(", ");
        return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(title) + "&dates=" + start + "/" + end + "&location=" + encodeURIComponent(loc);
      }

      function render(){
        document.documentElement.setAttribute("lang", lang);
        var C = W.couple;
        var groom = pick(C.groomNameBn, C.groomNameEn);
        var bride = pick(C.brideNameBn, C.brideNameEn);
        var coupleHeading = [groom, bride].filter(Boolean).join(lang === "bn" ? " ও " : " & ") || (lang === "bn" ? "শুভ বিবাহ" : "Wedding Invitation");
        var verse = pick(C.blessingsVerseBn, C.blessingsVerseEn);
        var inviteMsg = pick(C.invitationMessageBn, C.invitationMessageEn);
        var wedDateText = fmtDate(W.schedule.weddingDateISO, false);
        var wedTimeText = fmtDate(W.schedule.weddingDateISO, true);

        var html = "";
        if(IS_PREVIEW){
          html += '<div class="preview-ribbon">লাইভ স্টুডিও প্রিভিউ / Live Studio Preview — ' + esc(W.theme.nameBn) + '</div>';
        }

        // Top Bar
        html += '<header class="topbar"><span class="topbar-title">' + esc(coupleHeading) + '</span><div class="topbar-controls">';
        if(C.backgroundMusic){
          html += '<button type="button" class="music-btn" id="music-toggle">' + esc(musicPlaying ? s("musicPause") : s("musicPlay")) + '</button>';
        }
        if(W.allowEnglishToggle){
          html += '<div class="pill-toggle" role="group" aria-label="Language">' +
            '<button type="button" data-lang="bn" aria-pressed="'+(lang==="bn")+'">বাংলা</button>' +
            '<button type="button" data-lang="en" aria-pressed="'+(lang==="en")+'">EN</button></div>';
        }
        html += '</div></header><main>';

        // 1. শুভ বিবাহ — Interactive Cover
        html += '<section class="card center" id="cover">' +
          svgAlpana("c-tl") + svgAlpana("c-tr") + svgAlpana("c-bl") + svgAlpana("c-br") + svgBengaliCrest() +
          (verse ? '<p class="muted" style="margin:0 0 8px;font-size:13px;font-style:italic;">' + esc(verse) + '</p>' : '') +
          '<p class="kicker">' + esc(s("coverKicker")) + '</p>' +
          '<h1 class="hero-title">' + esc(coupleHeading) + '</h1>' +
          (wedDateText ? '<p style="margin:0 0 10px;font-weight:600;color:var(--accent);">' + esc(wedDateText) + '</p>' : '') +
          (C.couplePhoto ? '<div class="photo-frame"><img src="' + esc(C.couplePhoto.url) + '" alt="' + esc(coupleHeading) + '" style="object-position:' + C.couplePhoto.focalX + '% ' + C.couplePhoto.focalY + '%"/></div>' : '') +
          (inviteMsg ? '<p style="margin:10px auto 0;max-width:40ch;">' + esc(inviteMsg) + '</p>' : '') +
          (!bookOpened
            ? '<div class="book-cover"><button type="button" id="open-book-btn" class="btn btn-primary" style="width:100%;flex:none;">' + esc(s("openBook")) + '</button>' +
              '<button type="button" id="skip-book-btn" style="margin-top:8px;background:none;border:0;color:var(--ink-muted);text-decoration:underline;cursor:pointer;font-size:13px;min-height:38px;">' + esc(s("skipBook")) + '</button></div>'
            : '') +
          '</section>';

        // 2. পাত্র ও পাত্রীর পরিচয়
        var hasBrideInfo = bride || C.brideParentsBn || C.brideParentsEn || C.brideBioBn || C.brideBioEn || C.bridePhoto;
        var hasGroomInfo = groom || C.groomParentsBn || C.groomParentsEn || C.groomBioBn || C.groomBioEn || C.groomPhoto;
        var familyInfo = pick(C.familyInfoBn, C.familyInfoEn);
        if(hasBrideInfo || hasGroomInfo || familyInfo){
          html += '<section class="card" id="couple"><p class="kicker center">' + esc(s("coupleKicker")) + '</p>' +
            '<h2 class="sec-title center">' + esc(s("coupleKicker")) + '</h2>' +
            '<div class="portrait-grid ' + (hasBrideInfo && hasGroomInfo ? 'two-col' : '') + '">';
          if(hasGroomInfo){
            html += '<div class="portrait-card">' +
              (C.groomPhoto ? '<div class="portrait-box"><img class="portrait-img" src="' + esc(C.groomPhoto.url) + '" alt="' + esc(groom) + '" style="object-position:' + C.groomPhoto.focalX + '% ' + C.groomPhoto.focalY + '%"/></div>' : '') +
              '<p class="kicker">' + esc(s("groomLbl")) + '</p>' +
              '<h3 style="font-size:20px;">' + esc(groom) + '</h3>' +
              (pick(C.groomParentsBn, C.groomParentsEn) ? '<p class="muted" style="margin:4px 0;font-size:13px;">' + esc(pick(C.groomParentsBn, C.groomParentsEn)) + '</p>' : '') +
              (pick(C.groomBioBn, C.groomBioEn) ? '<p style="margin:6px 0 0;font-size:13.5px;">' + esc(pick(C.groomBioBn, C.groomBioEn)) + '</p>' : '') +
              '</div>';
          }
          if(hasBrideInfo){
            html += '<div class="portrait-card">' +
              (C.bridePhoto ? '<div class="portrait-box"><img class="portrait-img" src="' + esc(C.bridePhoto.url) + '" alt="' + esc(bride) + '" style="object-position:' + C.bridePhoto.focalX + '% ' + C.bridePhoto.focalY + '%"/></div>' : '') +
              '<p class="kicker">' + esc(s("brideLbl")) + '</p>' +
              '<h3 style="font-size:20px;">' + esc(bride) + '</h3>' +
              (pick(C.brideParentsBn, C.brideParentsEn) ? '<p class="muted" style="margin:4px 0;font-size:13px;">' + esc(pick(C.brideParentsBn, C.brideParentsEn)) + '</p>' : '') +
              (pick(C.brideBioBn, C.brideBioEn) ? '<p style="margin:6px 0 0;font-size:13.5px;">' + esc(pick(C.brideBioBn, C.brideBioEn)) + '</p>' : '') +
              '</div>';
          }
          html += '</div>' + (familyInfo ? '<p class="center muted" style="margin:14px 0 0;font-size:14px;border-top:1px solid var(--border);padding-top:12px;">' + esc(familyInfo) + '</p>' : '') + '</section>';
        }

        // 3. আমাদের ভালোবাসার গল্প
        if(W.loveStories && W.loveStories.length > 0){
          html += '<section class="card" id="story"><p class="kicker">' + esc(s("storyKicker")) + '</p>' +
            '<h2 class="sec-title">' + esc(s("storyKicker")) + '</h2><div class="timeline">' +
            W.loveStories.map(function(st){
              return '<article class="story-item">' +
                (pick(st.dateLabelBn, st.dateLabelEn) ? '<div class="kicker" style="margin:0;">' + esc(pick(st.dateLabelBn, st.dateLabelEn)) + '</div>' : '') +
                '<h3 style="font-size:19px;">' + esc(pick(st.titleBn, st.titleEn)) + '</h3>' +
                (st.photo ? '<div class="photo-frame" style="margin:6px 0;"><img src="' + esc(st.photo.url) + '" alt="' + esc(pick(st.titleBn, st.titleEn)) + '" style="object-position:' + st.photo.focalX + '% ' + st.photo.focalY + '%"/></div>' : '') +
                (pick(st.storyBn, st.storyEn) ? '<p style="margin:0;font-size:14px;">' + esc(pick(st.storyBn, st.storyEn)) + '</p>' : '') +
                '</article>';
            }).join("") + '</div></section>';
        }

        // 4. বিবাহের শুভ অনুষ্ঠান
        if(W.ceremonies && W.ceremonies.length > 0){
          html += '<section class="card" id="events"><p class="kicker">' + esc(s("eventsKicker")) + '</p>' +
            '<h2 class="sec-title">' + esc(s("eventsKicker")) + '</h2><div class="timeline">' +
            W.ceremonies.map(function(ev){
              var mUrl = safeUrl(ev.mapsUrl);
              return '<article class="ceremony-item">' +
                '<h3 style="font-size:20px;">' + esc(pick(ev.titleBn, ev.titleEn)) + '</h3>' +
                (ev.eventDateISO ? '<div style="font-weight:600;color:var(--accent);font-size:14px;">' + esc(fmtDate(ev.eventDateISO, true)) + '</div>' : '') +
                (pick(ev.venueNameBn, ev.venueNameEn) ? '<div style="font-weight:600;font-size:14px;">' + esc(pick(ev.venueNameBn, ev.venueNameEn)) + '</div>' : '') +
                (pick(ev.venueAddressBn, ev.venueAddressEn) ? '<div class="muted" style="font-size:13.5px;">' + esc(pick(ev.venueAddressBn, ev.venueAddressEn)) + '</div>' : '') +
                (pick(ev.dressCodeBn, ev.dressCodeEn) ? '<div style="font-size:13px;"><strong>' + (lang==="bn"?"পোশাক":"Dress Code") + ':</strong> ' + esc(pick(ev.dressCodeBn, ev.dressCodeEn)) + '</div>' : '') +
                (mUrl ? '<div class="btn-row" style="margin-top:6px;"><a class="btn btn-secondary" href="' + esc(mUrl) + '" target="_blank" rel="noopener noreferrer" data-track="mapClick">' + esc(s("maps")) + '</a></div>' : '') +
                '</article>';
            }).join("") + '</div></section>';
        }

        // 5. শুভ লগ্ন ও কাউন্টডাউন
        var lagna = pick(W.schedule.lagnaTextBn, W.schedule.lagnaTextEn);
        if(W.schedule.weddingDateISO || lagna){
          html += '<section class="card center" id="countdown"><p class="kicker">' + esc(s("countdownKicker")) + '</p>' +
            '<h2 class="sec-title">' + esc(wedDateText || s("countdownKicker")) + '</h2>' +
            (wedTimeText ? '<p class="muted" style="margin:0 0 6px;font-size:14px;">' + esc(wedTimeText) + ' (' + esc(W.schedule.displayTimezone) + ')</p>' : '') +
            (lagna ? '<p style="margin:6px 0;font-weight:600;color:var(--accent);">' + esc(lagna) + '</p>' : '') +
            '<div id="countdown-slot" aria-live="polite"></div>' +
            (W.schedule.weddingDateISO
              ? '<div class="btn-row"><a class="btn btn-primary" href="' + esc(gcalUrl()) + '" target="_blank" rel="noopener noreferrer" data-track="calendarDownload">' + esc(s("gcal")) + '</a>' +
                '<a class="btn btn-secondary" href="/api/public/weddings/' + encodeURIComponent(W.slug) + '/calendar.ics?lang=' + lang + '" data-track="calendarDownload">' + esc(s("ics")) + '</a></div>'
              : '') +
            '</section>';
        }

        // 6. বিবাহের ঠিকানা
        var vName = pick(W.venue.nameBn, W.venue.nameEn);
        var vAddr = pick(W.venue.addressBn, W.venue.addressEn);
        var recText = pick(W.venue.receptionDetailsBn, W.venue.receptionDetailsEn);
        var vMap = safeUrl(W.venue.mapsUrl);
        if(vName || vAddr || recText){
          html += '<section class="card" id="venue"><p class="kicker">' + esc(s("venueKicker")) + '</p>' +
            '<h2 class="sec-title">' + esc(vName || s("venueKicker")) + '</h2>' +
            (vAddr ? '<p style="margin:0 0 10px;">' + esc(vAddr) + '</p>' : '') +
            '<div class="btn-row">' +
            (vMap ? '<a class="btn btn-primary" href="' + esc(vMap) + '" target="_blank" rel="noopener noreferrer" data-track="mapClick">' + esc(s("maps")) + '</a>' : '') +
            (vAddr ? '<button type="button" class="btn btn-secondary" id="copy-addr-btn">' + esc(s("copyAddr")) + '</button>' : '') +
            '</div>' +
            (recText ? '<div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--border);"><div class="kicker">' + esc(s("receptionLbl")) + '</div><p style="margin:0;font-size:14px;">' + esc(recText) + '</p></div>' : '') +
            '</section>';
        }

        // 7. আপনার উপস্থিতি আমাদের আনন্দ (Live RSVP + Optional Family WhatsApp)
        var waLink = "";
        if(W.contact.whatsappEnabled && W.contact.phoneE164){
          var digits = W.contact.phoneE164.replace(/\\D/g, "");
          var msg = (lang === "bn" ? "নমস্কার! " + coupleHeading + "-এর শুভ বিবাহের আমন্ত্রণ প্রসঙ্গে জানাচ্ছি।" : "Namaskar! Responding to the wedding invitation of " + coupleHeading + ".");
          waLink = "https://wa.me/" + digits + "?text=" + encodeURIComponent(msg);
        }
        html += '<section class="card" id="rsvp"><p class="kicker">' + esc(s("rsvpKicker")) + '</p>' +
          '<h2 class="sec-title">' + esc(s("rsvpKicker")) + '</h2>' +
          '<form id="rsvp-form" class="form-grid">' +
          '<input type="text" name="website" class="sr-only" tabindex="-1" autocomplete="off" />' +
          '<div><label class="field-lbl" for="r-name">' + esc(s("guestName")) + '</label><input id="r-name" name="guestName" class="input" required maxlength="120" /></div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
          '<div><label class="field-lbl" for="r-status">' + esc(s("attendance")) + '</label><select id="r-status" name="attendanceStatus" class="select">' +
          '<option value="ATTENDING">' + esc(s("attending")) + '</option><option value="MAYBE">' + esc(s("maybe")) + '</option><option value="DECLINED">' + esc(s("declined")) + '</option></select></div>' +
          '<div><label class="field-lbl" for="r-cnt">' + esc(s("attendees")) + '</label><input id="r-cnt" name="attendeeCount" type="number" min="1" max="20" value="1" class="input" /></div></div>' +
          (W.ceremonies.length > 0
            ? '<div><span class="field-lbl">' + esc(s("ceremonies")) + '</span><div class="check-row">' +
              W.ceremonies.map(function(ev){ return '<label class="check-chip"><input type="checkbox" name="ceremonyIds" value="' + esc(ev.id) + '" checked/><span>' + esc(pick(ev.titleBn, ev.titleEn)) + '</span></label>'; }).join("") +
              '</div></div>'
            : '') +
          '<div><label class="field-lbl" for="r-diet">' + esc(s("dietary")) + '</label><input id="r-diet" name="dietaryPreferences" class="input" maxlength="300" /></div>' +
          '<div><label class="field-lbl" for="r-msg">' + esc(s("message")) + '</label><textarea id="r-msg" name="personalMessage" rows="2" class="textarea" maxlength="600"></textarea></div>' +
          '<button type="submit" class="btn btn-primary" id="rsvp-submit">' + esc(s("submitRsvp")) + '</button>' +
          '<div id="rsvp-msg" aria-live="polite" style="font-size:13.5px;font-weight:600;"></div></form>' +
          (W.contact.phoneE164
            ? '<div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);"><div class="muted" style="font-size:13px;">' + esc(pick(W.contact.labelBn, W.contact.labelEn) || s("callFamily")) + ': <strong>' + esc(W.contact.phoneE164) + '</strong></div>' +
              '<div class="btn-row">' +
              (waLink ? '<a class="btn btn-secondary" href="' + esc(waLink) + '" target="_blank" rel="noopener noreferrer" data-track="whatsappClick">' + esc(s("whatsappRsvp")) + '</a>' : '') +
              '<a class="btn btn-secondary" href="tel:' + esc(W.contact.phoneE164) + '">' + esc(s("callFamily")) + '</a></div></div>'
            : '') +
          '</section>';

        // 8. আশীর্বাদ ও শুভেচ্ছা
        if(W.features.allowBlessings || (W.blessings && W.blessings.length > 0)){
          html += '<section class="card" id="wishes"><p class="kicker">' + esc(s("blessingsKicker")) + '</p>' +
            '<h2 class="sec-title">' + esc(s("blessingsKicker")) + '</h2>';
          if(W.blessings.length > 0){
            html += '<div class="timeline" style="margin-bottom:14px;">' +
              W.blessings.map(function(b){
                return '<article class="wish-item"><p style="margin:0;font-size:14.5px;">“' + esc(b.message) + '”</p><div class="muted" style="font-size:12.5px;">— <strong>' + esc(b.authorName) + '</strong>' + (b.relation ? ' (' + esc(b.relation) + ')' : '') + '</div></article>';
              }).join("") + '</div>';
          }
          if(W.features.allowBlessings){
            html += '<form id="wish-form" class="form-grid">' +
              '<input type="text" name="website" class="sr-only" tabindex="-1" autocomplete="off" />' +
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
              '<div><label class="field-lbl" for="w-author">' + esc(s("wishAuthor")) + '</label><input id="w-author" name="authorName" class="input" required maxlength="100" /></div>' +
              '<div><label class="field-lbl" for="w-rel">' + esc(s("wishRelation")) + '</label><input id="w-rel" name="relation" class="input" maxlength="80" /></div></div>' +
              '<div><label class="field-lbl" for="w-msg">' + esc(s("wishText")) + '</label><textarea id="w-msg" name="message" rows="2" class="textarea" required maxlength="600"></textarea></div>' +
              '<button type="submit" class="btn btn-secondary" id="wish-submit">' + esc(s("submitWish")) + '</button>' +
              '<div id="wish-feedback" aria-live="polite" style="font-size:13px;font-weight:600;"></div></form>';
          }
          html += '</section>';
        }

        // 9. স্মৃতির অ্যালবাম (Real photos, invitation video & optional moderated guest photo uploads)
        var allGallery = (W.gallery || []).map(function(g){ return { url: g.url, cap: pick(g.captionBn, g.captionEn), fx: g.focalX, fy: g.focalY }; })
          .concat((W.approvedGuestPhotos || []).map(function(g){ return { url: g.url, cap: (g.caption ? g.caption + " — " : "") + g.uploaderName, fx: g.focalX, fy: g.focalY }; }));
        if(allGallery.length > 0 || C.coverVideo || W.features.allowGuestUploads){
          html += '<section class="card" id="gallery"><p class="kicker">' + esc(s("galleryKicker")) + '</p>' +
            '<h2 class="sec-title">' + esc(s("galleryKicker")) + '</h2>';
          if(C.coverVideo){
            html += '<div style="margin-bottom:14px;border-radius:12px;overflow:hidden;border:1px solid var(--border);"><video controls playsinline preload="metadata" style="width:100%;display:block;" src="' + esc(C.coverVideo.url) + '"></video></div>';
          }
          if(allGallery.length > 0){
            html += '<div class="gallery-grid">' +
              allGallery.map(function(item, idx){
                return '<button type="button" class="gallery-tile" data-gidx="' + idx + '"><img src="' + esc(item.url) + '" alt="' + esc(item.cap || coupleHeading) + '" style="object-position:' + item.fx + '% ' + item.fy + '%"/></button>';
              }).join("") + '</div>';
          }
          if(W.features.allowGuestUploads){
            html += '<form id="guest-upload-form" class="form-grid" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);">' +
              '<div style="font-weight:700;font-size:14.5px;">' + esc(s("uploadTitle")) + '</div>' +
              '<div><label class="field-lbl" for="gu-name">' + esc(s("uploadName")) + '</label><input id="gu-name" name="uploaderName" class="input" required maxlength="100" /></div>' +
              '<div><label class="field-lbl" for="gu-cap">' + esc(s("uploadCaption")) + '</label><input id="gu-cap" name="caption" class="input" maxlength="200" /></div>' +
              '<div><input id="gu-file" name="file" type="file" accept="image/jpeg,image/png,image/webp" required class="input" /></div>' +
              '<label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;"><input type="checkbox" name="consent" required style="margin-top:3px;" /><span>' + esc(s("uploadConsent")) + '</span></label>' +
              '<button type="submit" class="btn btn-secondary" id="gu-submit">' + esc(s("uploadBtn")) + '</button>' +
              '<div id="gu-feedback" aria-live="polite" style="font-size:13px;font-weight:600;"></div></form>';
          }
          html += '</section>';
        }

        // 10. কৃতজ্ঞতা
        var thanks = pick(C.thankYouMessageBn, C.thankYouMessageEn);
        html += '<section class="card center" id="thanks"><p class="kicker">' + esc(s("thanksKicker")) + '</p>' +
          '<h2 class="sec-title">' + esc(coupleHeading) + '</h2>' +
          (thanks ? '<p style="margin:0 auto;max-width:42ch;">' + esc(thanks) + '</p>' : '') +
          '</section></main>';

        html += '<footer class="brand-footer">' + esc(s("brandCredit")) + '</footer>';
        html += '<nav class="dock" aria-label="Quick navigation">' +
          '<a href="#events">' + esc(s("dockEvents")) + '</a>' +
          '<a href="#venue">' + esc(s("dockVenue")) + '</a>' +
          '<a href="#wishes">' + esc(s("dockWishes")) + '</a>' +
          '<a href="#rsvp" class="primary">' + esc(s("dockRsvp")) + '</a></nav>';

        document.getElementById("root").innerHTML = html;
        bindEvents(allGallery, vAddr);
        startCountdown();
      }

      function bindEvents(allGallery, vAddr){
        document.querySelectorAll("[data-lang]").forEach(function(b){
          b.onclick = function(){ lang = b.getAttribute("data-lang") || "bn"; render(); };
        });
        var openBtn = document.getElementById("open-book-btn");
        if(openBtn) openBtn.onclick = function(){ bookOpened = true; render(); var next = document.getElementById("couple") || document.getElementById("events") || document.getElementById("countdown"); if(next) next.scrollIntoView({behavior:"smooth"}); };
        var skipBtn = document.getElementById("skip-book-btn");
        if(skipBtn) skipBtn.onclick = function(){ bookOpened = true; render(); var next = document.getElementById("events") || document.getElementById("venue"); if(next) next.scrollIntoView({behavior:"smooth"}); };

        var musicBtn = document.getElementById("music-toggle");
        if(musicBtn && W.couple.backgroundMusic){
          musicBtn.onclick = function(){
            if(!audioEl){ audioEl = new Audio(W.couple.backgroundMusic.url); audioEl.loop = true; }
            if(musicPlaying){ audioEl.pause(); musicPlaying = false; }
            else { audioEl.play().catch(function(){}); musicPlaying = true; }
            musicBtn.textContent = musicPlaying ? s("musicPause") : s("musicPlay");
          };
        }

        var copyBtn = document.getElementById("copy-addr-btn");
        if(copyBtn && vAddr){
          copyBtn.onclick = function(){
            if(navigator.clipboard) navigator.clipboard.writeText(vAddr).then(function(){ toast(s("copiedAddr")); });
          };
        }
        document.querySelectorAll("[data-track]").forEach(function(el){
          el.addEventListener("click", function(){ track(el.getAttribute("data-track")); });
        });

        // Gallery lightbox
        var lb = document.getElementById("lightbox");
        var lbImg = document.getElementById("lb-img");
        var lbCap = document.getElementById("lb-cap");
        document.querySelectorAll("[data-gidx]").forEach(function(btn){
          btn.onclick = function(){
            var item = allGallery[Number(btn.getAttribute("data-gidx"))];
            if(!item) return;
            lbImg.src = item.url; lbImg.alt = item.cap || ""; lbCap.textContent = item.cap || "";
            lb.hidden = false;
          };
        });
        document.getElementById("lb-close").onclick = function(){ lb.hidden = true; };

        // Live RSVP Form
        var rsvpForm = document.getElementById("rsvp-form");
        if(rsvpForm){
          rsvpForm.onsubmit = function(ev){
            ev.preventDefault();
            var fd = new FormData(rsvpForm);
            var cids = [];
            rsvpForm.querySelectorAll('input[name="ceremonyIds"]:checked').forEach(function(cb){ cids.push(cb.value); });
            var btn = document.getElementById("rsvp-submit");
            var fb = document.getElementById("rsvp-msg");
            btn.disabled = true;
            fetch("/api/public/weddings/" + encodeURIComponent(W.slug) + "/rsvp", {
              method:"POST", headers:{"Content-Type":"application/json"},
              body: JSON.stringify({
                guestName: String(fd.get("guestName")||"").trim(),
                attendanceStatus: String(fd.get("attendanceStatus")||"ATTENDING"),
                attendeeCount: Number(fd.get("attendeeCount")||1),
                selectedCeremonyIds: cids,
                dietaryPreferences: String(fd.get("dietaryPreferences")||"").trim(),
                personalMessage: String(fd.get("personalMessage")||"").trim(),
                website: String(fd.get("website")||"")
              })
            }).then(function(r){ return r.json().then(function(j){ return {ok:r.ok, j:j}; }); })
              .then(function(res){
                btn.disabled = false;
                if(res.ok && res.j.ok){ fb.style.color = "var(--accent)"; fb.textContent = s("rsvpSaved"); rsvpForm.reset(); toast(s("rsvpSaved")); }
                else { fb.style.color = "#B91C1C"; fb.textContent = (res.j.error && res.j.error.message) || "Failed"; }
              }).catch(function(){ btn.disabled = false; fb.textContent = "Network error"; });
          };
        }

        // Live Blessing Form
        var wishForm = document.getElementById("wish-form");
        if(wishForm){
          wishForm.onsubmit = function(ev){
            ev.preventDefault();
            var fd = new FormData(wishForm);
            var btn = document.getElementById("wish-submit");
            var fb = document.getElementById("wish-feedback");
            btn.disabled = true;
            fetch("/api/public/weddings/" + encodeURIComponent(W.slug) + "/blessings", {
              method:"POST", headers:{"Content-Type":"application/json"},
              body: JSON.stringify({
                authorName: String(fd.get("authorName")||"").trim(),
                relation: String(fd.get("relation")||"").trim(),
                message: String(fd.get("message")||"").trim(),
                website: String(fd.get("website")||"")
              })
            }).then(function(r){ return r.json().then(function(j){ return {ok:r.ok, j:j}; }); })
              .then(function(res){
                btn.disabled = false;
                if(res.ok && res.j.ok){ fb.style.color = "var(--accent)"; fb.textContent = s("wishSaved"); wishForm.reset(); }
                else { fb.style.color = "#B91C1C"; fb.textContent = (res.j.error && res.j.error.message) || "Failed"; }
              }).catch(function(){ btn.disabled = false; fb.textContent = "Network error"; });
          };
        }

        // Consent-Based Guest Photo Upload
        var guForm = document.getElementById("guest-upload-form");
        if(guForm){
          guForm.onsubmit = function(ev){
            ev.preventDefault();
            var fd = new FormData(guForm);
            var btn = document.getElementById("gu-submit");
            var fb = document.getElementById("gu-feedback");
            btn.disabled = true;
            fetch("/api/public/weddings/" + encodeURIComponent(W.slug) + "/guest-uploads", { method:"POST", body: fd })
              .then(function(r){ return r.json().then(function(j){ return {ok:r.ok, j:j}; }); })
              .then(function(res){
                btn.disabled = false;
                if(res.ok && res.j.ok){ fb.style.color = "var(--accent)"; fb.textContent = s("uploadSaved"); guForm.reset(); }
                else { fb.style.color = "#B91C1C"; fb.textContent = (res.j.error && res.j.error.message) || "Upload failed"; }
              }).catch(function(){ btn.disabled = false; fb.textContent = "Upload error"; });
          };
        }
      }

      function startCountdown(){
        clearInterval(cdTimer);
        var slot = document.getElementById("countdown-slot");
        if(!slot || !W.schedule.weddingDateISO) return;
        function tick(){
          var diff = Math.floor((Date.parse(W.schedule.weddingDateISO) - Date.now()) / 1000);
          if(diff <= 0){
            slot.innerHTML = '<div style="margin:12px 0;padding:12px;border-radius:10px;background:var(--surface-alt);border:1px solid var(--gold);font-weight:600;">' + esc(s("celebrationBanner")) + '</div>';
            clearInterval(cdTimer);
            return;
          }
          var d = Math.floor(diff/86400), h = Math.floor((diff%86400)/3600), m = Math.floor((diff%3600)/60), sc = diff%60;
          slot.innerHTML = '<div class="countdown-grid">' +
            '<div class="cd-box"><span class="cd-num">'+bnDigits(d)+'</span><span class="cd-lbl">'+esc(s("days"))+'</span></div>' +
            '<div class="cd-box"><span class="cd-num">'+bnDigits(String(h).padStart(2,"0"))+'</span><span class="cd-lbl">'+esc(s("hours"))+'</span></div>' +
            '<div class="cd-box"><span class="cd-num">'+bnDigits(String(m).padStart(2,"0"))+'</span><span class="cd-lbl">'+esc(s("mins"))+'</span></div>' +
            '<div class="cd-box"><span class="cd-num">'+bnDigits(String(sc).padStart(2,"0"))+'</span><span class="cd-lbl">'+esc(s("secs"))+'</span></div></div>';
        }
        tick();
        cdTimer = setInterval(tick, 1000);
      }

      render();
      track("visit");
    })();
  </script>
</body>
</html>`;
}
