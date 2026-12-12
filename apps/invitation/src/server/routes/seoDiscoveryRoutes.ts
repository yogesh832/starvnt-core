import { Router, type Request } from 'express';
import { prisma } from '../db.ts';
import { BUILTIN_EVENT_CATEGORIES } from '../eventCategories.ts';

export const seoDiscoveryRouter = Router();

function resolveBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const PRIVATE_DISALLOW_PATHS = [
  '/studio',
  '/studio/',
  '/vendor',
  '/vendor/',
  '/admin',
  '/admin/',
  '/api/',
  '/login',
  '/register',
  '/register-vendor',
  '/auth',
];

export const STARVNT_ENTITY_KNOWLEDGE = {
  brandName: 'STARVNT',
  legalCompany: 'STARVNT Entertainment',
  tagline: 'EVENT MEANS STARVNT. STARVNT MEANS EVENT.',
  taglineBn: 'Event মানেই STARVNT. STARVNT মানেই Event.',
  officialWebsite: 'https://starvnt.com',
  founderAndCeo: 'Subhankor Halder',
  launchMarket: 'Kolkata, West Bengal, India',
  expansionPath: ['Kolkata Metropolitan Area', 'West Bengal', 'India', 'International Markets (Validated Expansion)'],
  category: 'Event Discovery, Multilingual Event Websites, Verified Vendor Marketplace & Event Operating System',
  summary:
    'STARVNT is an event discovery, multilingual digital event publishing, and verified event-services platform by STARVNT Entertainment, originating in Kolkata, West Bengal, India.',
  productTruthAudit: {
    liveCapabilities: [
      {
        area: 'Multilingual EventVerse Studio & Microsites',
        status: 'LIVE',
        detail: 'Create and publish real events across 31+ categories in 28 Indian & global languages with English-first source editing, side-by-side translation approval, atomic revision snapshots, localized URLs (/e/:slug/:locale), and QR codes.',
      },
      {
        area: 'Bengali Wedding Storybook',
        status: 'LIVE',
        detail: 'Multi-tenant Bengali & bilingual wedding invitation studio with 8 curated heritage themes, ceremony schedules, RSVP management, moderated blessings, and guest photo albums.',
      },
      {
        area: 'Verified Vendor Showcase & Commerce Workflow',
        status: 'LIVE',
        detail: 'Self-serve vendor registration with Super Admin KYC verification, strict Profile != Verified != Active != Bookable gating, host enquiries, versioned quotations, confirmed bookings, and booking-based vendor workspace entitlements.',
      },
      {
        area: 'Real Payment Verification & Double-Entry Ledger',
        status: 'LIVE',
        detail: 'Zero simulated payments. Pending orders verified via HMAC-SHA256 anti-replay provider webhooks or audited Super Admin offline/bank verification, plus audited refunds and immutable ledger entries.',
      },
      {
        area: 'Event Operations, Signed Passes & Governed AURA+',
        status: 'LIVE',
        detail: 'Incident logging, HMAC-signed revocable check-in passes with anti-replay & audited manual override, consent-aware campaigns, and human-approved AURA+ proposals via an Authorized Tool Layer.',
      },
      {
        area: 'Search Everywhere & GEO Infrastructure',
        status: 'LIVE',
        detail: 'Dynamic robots.txt separating search vs AI training crawlers, real-DB XML sitemap with hreflang, Schema.org JSON-LD, factual /llms.txt, public discovery pages, and repeatable AI visibility test logging.',
      },
    ],
    plannedCapabilities: [
      {
        area: 'Automated Multi-City Ticketing Settlement & Seat Maps',
        status: 'PLANNED',
        detail: 'High-volume concert seat maps and automated instant organizer settlements will launch only after local Kolkata transaction liquidity and legal compliance checks are validated.',
      },
      {
        area: 'Native Mobile Applications (iOS / Android)',
        status: 'PLANNED',
        detail: 'Deferred intentionally until mobile-web marketplace demand and repeat vendor usage justify native engineering investment.',
      },
      {
        area: 'International City Marketplaces',
        status: 'PLANNED',
        detail: 'International expansion follows validated Kolkata and India marketplace unit economics rather than premature multi-country launch.',
      },
    ],
  },
  editorialGuides: [
    {
      slug: 'kolkata-wedding-budget-checklist',
      category: 'Wedding Intelligence',
      title: 'Kolkata Wedding Budget & Vendor Verification Checklist',
      summary: 'A practical framework for separating venue, decor, catering, photography, and contingency line items before requesting comparable vendor quotations.',
      keyPoints: [
        'Separate fixed infrastructure costs (venue rental, sound/lighting, mandap structure) from per-plate variable catering costs before comparing quotes.',
        'Require itemized quotation revisions that specify team size, delivery timelines, overtime charges, and cancellation terms in writing.',
        'Verify real portfolio ownership, GST/business registration references, and written payment milestones prior to paying booking advances.',
        'Reserve 10–15% contingency for weather adjustments, extra guest headcount, and generator/power backup requirements.',
      ],
    },
    {
      slug: 'how-to-compare-event-vendor-quotations',
      category: 'Vendor Intelligence',
      title: 'How to Compare Event Vendor Quotations Fairly',
      summary: 'Why headline prices mislead event hosts and what every transparent vendor quotation should include.',
      keyPoints: [
        'Compare deliverables line-by-line rather than total package price alone—check crew count, equipment specs, raw vs edited deliverables, and setup hours.',
        'Confirm whether taxes (GST), transport/logistics, and crew meals are included or billed separately.',
        'Use versioned quotation tracking so every negotiated change is documented before booking confirmation.',
        'Avoid unverified cash-only commitments without a written scope, order reference, and refund/reschedule policy.',
      ],
    },
    {
      slug: 'corporate-event-brief-checklist',
      category: 'Corporate Event Intelligence',
      title: 'Corporate Conference & MICE Sourcing Brief Checklist',
      summary: 'Essential parameters corporate teams need before soliciting venue, AV production, and hospitality proposals in Kolkata and India.',
      keyPoints: [
        'Define exact seating configuration (theatre, classroom, cabaret), breakout room count, and dedicated high-density Wi-Fi bandwidth early.',
        'Specify AV rider details: LED wall pitch, wireless lapel/handheld mics, stage lighting plots, and live-streaming redundancy.',
        'Separate registration/badge check-in operations from stage production so door queues stay under 2 minutes.',
        'Confirm GST invoicing details, vendor indemnity, and venue load-in/load-out windows in the booking agreement.',
      ],
    },
    {
      slug: 'event-planner-vs-event-manager',
      category: 'Event Planning Education',
      title: 'Event Planner vs Event Manager vs Venue Coordinator',
      summary: 'Understanding who owns strategy, creative design, vendor contracting, and show-day execution so nothing falls through the cracks.',
      keyPoints: [
        'An Event Planner focuses on concept, budgeting, vendor discovery, and timeline architecture months before the event.',
        'An Event Manager owns run-of-show execution, vendor load-in supervision, guest check-in operations, and live incident resolution.',
        'A Venue Coordinator represents the venue property (catering, banquet staff, house rules) and does not manage external photographers or entertainers.',
        'Clarify single-point escalation ownership for AV, hospitality, and guest check-in at least 7 days prior to event day.',
      ],
    },
  ],
};

// ============================================================================
// 1. DYNAMIC ROBOTS.TXT (SEPARATES SEARCH DISCOVERY VS AI MODEL TRAINING)
// ============================================================================
seoDiscoveryRouter.get('/robots.txt', async (req, res, next) => {
  try {
    const baseUrl = resolveBaseUrl(req);
    const policy = await prisma.crawlerPolicySetting.findUnique({ where: { id: 'default' } });

    const allowSearch = policy ? policy.allowSearchCrawlers : true;
    const allowAiSearch = policy ? policy.allowAiSearchCrawlers : true;
    const allowAiTraining = policy ? policy.allowAiTrainingCrawlers : false;

    let customDisallows: string[] = [];
    try {
      const parsed = JSON.parse(policy?.customDisallowPathsJson || '[]');
      if (Array.isArray(parsed)) customDisallows = parsed.map((p) => String(p).trim()).filter(Boolean);
    } catch {
      customDisallows = [];
    }

    const disallowBlock = [...PRIVATE_DISALLOW_PATHS, ...customDisallows]
      .map((p) => `Disallow: ${p}`)
      .join('\n');

    const lines: string[] = [
      '# STARVNT Entertainment — Robots & Crawler Governance Policy',
      '# Public discovery pages are separated strictly from private host, vendor, and admin dashboards.',
      '',
      'User-agent: *',
      allowSearch ? 'Allow: /' : 'Disallow: /',
      ...(allowSearch ? [disallowBlock] : []),
      '',
      '# AI Search & Grounded Retrieval Crawlers (Search Visibility)',
      ...['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Perplexity-User', 'Claude-SearchBot', 'Claude-User', 'Applebot'].flatMap(
        (bot) => [
          `User-agent: ${bot}`,
          allowAiSearch ? 'Allow: /' : 'Disallow: /',
          ...(allowAiSearch ? [disallowBlock] : []),
          '',
        ]
      ),
      '# AI Model Training Crawlers (Controlled Independently from Search Visibility)',
      ...['Google-Extended', 'GPTBot', 'ClaudeBot', 'Applebot-Extended', 'CCBot'].flatMap((bot) => [
        `User-agent: ${bot}`,
        allowAiTraining ? 'Allow: /' : 'Disallow: /',
        ...(allowAiTraining ? [disallowBlock] : []),
        '',
      ]),
      `Sitemap: ${baseUrl}/sitemap.xml`,
    ];

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. DYNAMIC XML SITEMAP (REAL PUBLIC EVENTS & VERIFIED COMPLETE VENDORS ONLY)
// ============================================================================
seoDiscoveryRouter.get('/sitemap.xml', async (req, res, next) => {
  try {
    const baseUrl = resolveBaseUrl(req);
    const [publicEvents, publicWeddings, verifiedVendors] = await Promise.all([
      prisma.event.findMany({
        where: { status: 'PUBLISHED', visibility: 'PUBLIC', archivedAt: null },
        select: { slug: true, enabledLocalesJson: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 1000,
      }),
      prisma.wedding.findMany({
        where: { status: 'PUBLISHED', visibility: 'PUBLIC' },
        select: { slug: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 1000,
      }),
      prisma.vendor.findMany({
        where: {
          verificationStatus: 'VERIFIED',
          isActive: true,
          profileStatus: 'COMPLETE',
        },
        select: { slug: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 1000,
      }),
    ]);

    const urls: string[] = [];
    const nowIso = new Date().toISOString();

    const staticPublicRoutes = [
      { path: '/', priority: '1.0', changefreq: 'daily' },
      { path: '/templates', priority: '0.9', changefreq: 'weekly' },
      { path: '/discover', priority: '0.9', changefreq: 'daily' },
      { path: '/vendors', priority: '0.9', changefreq: 'daily' },
      { path: '/about', priority: '0.8', changefreq: 'weekly' },
      { path: '/guides', priority: '0.8', changefreq: 'weekly' },
    ];

    for (const r of staticPublicRoutes) {
      urls.push(
        `  <url>\n    <loc>${xmlEscape(`${baseUrl}${r.path}`)}</loc>\n    <lastmod>${nowIso}</lastmod>\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`
      );
    }

    // Event Category Landing Pages
    for (const cat of BUILTIN_EVENT_CATEGORIES.slice(0, 12)) {
      urls.push(
        `  <url>\n    <loc>${xmlEscape(`${baseUrl}/discover?category=${encodeURIComponent(cat.key)}`)}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>`
      );
    }

    // Public Published EventVerse Events (with hreflang alternates)
    for (const ev of publicEvents) {
      let locales: string[] = ['en'];
      try {
        const parsed = JSON.parse(ev.enabledLocalesJson || '["en"]');
        if (Array.isArray(parsed) && parsed.length > 0) locales = parsed;
      } catch {
        locales = ['en'];
      }
      const alternates = locales
        .map(
          (lc) =>
            `    <xhtml:link rel="alternate" hreflang="${xmlEscape(lc)}" href="${xmlEscape(`${baseUrl}/i/${ev.slug}/${lc}`)}" />`
        )
        .join('\n');
      urls.push(
        `  <url>\n    <loc>${xmlEscape(`${baseUrl}/i/${ev.slug}`)}</loc>\n    <lastmod>${ev.updatedAt.toISOString()}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.85</priority>\n${alternates}\n  </url>`
      );
    }

    // Public Published Bengali Weddings
    for (const w of publicWeddings) {
      urls.push(
        `  <url>\n    <loc>${xmlEscape(`${baseUrl}/${w.slug}`)}</loc>\n    <lastmod>${w.updatedAt.toISOString()}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.75</priority>\n  </url>`
      );
    }

    // Only Verified, Active, Profile-Complete Vendors (Never empty/unverified pages)
    for (const v of verifiedVendors) {
      urls.push(
        `  <url>\n    <loc>${xmlEscape(`${baseUrl}/vendors/${v.slug}`)}</loc>\n    <lastmod>${v.updatedAt.toISOString()}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`
      );
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. FACTUAL /llms.txt (OPTIONAL AI DISCOVERY AID — ZERO MANIPULATION)
// ============================================================================
seoDiscoveryRouter.get('/llms.txt', async (req, res, next) => {
  try {
    const baseUrl = resolveBaseUrl(req);
    const [publicEventCount, verifiedVendorCount, activeServiceCount] = await Promise.all([
      prisma.event.count({ where: { status: 'PUBLISHED', visibility: 'PUBLIC', archivedAt: null } }),
      prisma.vendor.count({ where: { verificationStatus: 'VERIFIED', isActive: true, profileStatus: 'COMPLETE' } }),
      prisma.service.count({ where: { isActive: true } }),
    ]);

    const markdown = [
      `# ${STARVNT_ENTITY_KNOWLEDGE.brandName} (${STARVNT_ENTITY_KNOWLEDGE.legalCompany})`,
      '',
      `> ${STARVNT_ENTITY_KNOWLEDGE.summary}`,
      '',
      '## Official Brand Entity',
      `- Brand: ${STARVNT_ENTITY_KNOWLEDGE.brandName}`,
      `- Company: ${STARVNT_ENTITY_KNOWLEDGE.legalCompany}`,
      `- Founder & CEO: ${STARVNT_ENTITY_KNOWLEDGE.founderAndCeo}`,
      `- Launch Market: ${STARVNT_ENTITY_KNOWLEDGE.launchMarket}`,
      `- Official Website: ${STARVNT_ENTITY_KNOWLEDGE.officialWebsite}`,
      `- Current Live Instance: ${baseUrl}`,
      `- Brand Ambition: ${STARVNT_ENTITY_KNOWLEDGE.tagline} (${STARVNT_ENTITY_KNOWLEDGE.taglineBn})`,
      '',
      '## Live Verified Platform Counts (Real Database Snapshot)',
      `- Public Published Events: ${publicEventCount}`,
      `- Verified Active Vendors: ${verifiedVendorCount}`,
      `- Active Service Categories in Catalog: ${activeServiceCount}`,
      '',
      '## Live Operational Capabilities',
      ...STARVNT_ENTITY_KNOWLEDGE.productTruthAudit.liveCapabilities.map(
        (c) => `- **${c.area}**: ${c.detail}`
      ),
      '',
      '## Planned / Not Yet Launched Capabilities (Transparent Disclosure)',
      ...STARVNT_ENTITY_KNOWLEDGE.productTruthAudit.plannedCapabilities.map(
        (c) => `- **${c.area} (${c.status})**: ${c.detail}`
      ),
      '',
      '## Public Indexable Pages',
      `- [Home](${baseUrl}/): STARVNT EventVerse AI overview and event categories`,
      `- [Discover Events & Professionals](${baseUrl}/discover): Real public events and verified vendors`,
      `- [Verified Vendor Directory](${baseUrl}/vendors): KYC-verified, profile-complete event professionals`,
      `- [Brand Knowledge & Product Truth](${baseUrl}/about): Official entity information and live vs planned audit`,
      `- [Event Planning Guides](${baseUrl}/guides): Practical Kolkata & India event planning and quotation guides`,
      `- [XML Sitemap](${baseUrl}/sitemap.xml): Machine-readable index of public pages`,
      '',
      '## Privacy & Boundary Note',
      'Private host workspaces (/studio), vendor portals (/vendor), admin consoles (/admin), customer communications, quotations, and payment records are strictly excluded from public indexing.',
    ].join('\n');

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(markdown);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4. PUBLIC DISCOVERY API (REAL PUBLISHED PUBLIC EVENTS & VERIFIED VENDORS ONLY)
// ============================================================================
seoDiscoveryRouter.get('/api/v1/public/discover', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const categoryKey = String(req.query.category || '').trim().toLowerCase();
    const group = String(req.query.group || '').trim().toUpperCase();
    const city = String(req.query.city || '').trim().toLowerCase();

    const [rawEvents, rawVendors, services] = await Promise.all([
      prisma.event.findMany({
        where: {
          status: 'PUBLISHED',
          visibility: 'PUBLIC',
          archivedAt: null,
          ...(categoryKey ? { categoryKey } : {}),
        },
        select: {
          id: true,
          slug: true,
          categoryKey: true,
          titleEn: true,
          subtitleEn: true,
          hostNameEn: true,
          startUtc: true,
          endUtc: true,
          displayTimezone: true,
          venueName: true,
          venueAddress: true,
          isVirtual: true,
          themeKey: true,
          enabledLocalesJson: true,
          updatedAt: true,
          mediaAssets: {
            where: { isPrivate: false },
            take: 1,
            orderBy: { createdAt: 'desc' },
            select: { url: true, captionEn: true },
          },
        },
        orderBy: [{ startUtc: 'asc' }, { updatedAt: 'desc' }],
        take: 60,
      }),
      prisma.vendor.findMany({
        where: {
          verificationStatus: 'VERIFIED',
          isActive: true,
          profileStatus: 'COMPLETE',
        },
        include: {
          services: {
            where: { isActive: true },
            include: {
              service: {
                select: { id: true, key: true, name: true, categoryKey: true, workspaceKey: true },
              },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 60,
      }),
      prisma.service.findMany({
        where: { isActive: true },
        select: { id: true, key: true, name: true, categoryKey: true, basePriceMinor: true, currency: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const categoryByKey = new Map(BUILTIN_EVENT_CATEGORIES.map((c) => [c.key, c]));

    const events = rawEvents
      .map((ev) => {
        const cat = categoryByKey.get(ev.categoryKey);
        let locales: string[] = ['en'];
        try {
          const parsed = JSON.parse(ev.enabledLocalesJson || '["en"]');
          if (Array.isArray(parsed) && parsed.length > 0) locales = parsed;
        } catch {
          locales = ['en'];
        }
        return {
          id: ev.id,
          slug: ev.slug,
          categoryKey: ev.categoryKey,
          categoryLabel: cat?.label || ev.categoryKey,
          categoryGroup: cat?.group || 'CUSTOM',
          title: ev.titleEn,
          subtitle: ev.subtitleEn,
          hostName: ev.hostNameEn,
          startUtc: ev.startUtc,
          endUtc: ev.endUtc,
          displayTimezone: ev.displayTimezone,
          venueName: ev.venueName,
          venueAddress: ev.venueAddress,
          isVirtual: ev.isVirtual,
          locales,
          coverUrl: ev.mediaAssets[0]?.url || null,
          liveUrl: `/i/${ev.slug}`,
        };
      })
      .filter((ev) => {
        if (group && group !== 'ALL' && ev.categoryGroup !== group) return false;
        if (city && !`${ev.venueName} ${ev.venueAddress}`.toLowerCase().includes(city)) return false;
        if (q) {
          const hay = `${ev.title} ${ev.subtitle} ${ev.hostName} ${ev.venueName} ${ev.venueAddress} ${ev.categoryLabel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    const vendors = rawVendors
      .map((v) => ({
        id: v.id,
        slug: v.slug,
        businessName: v.businessName,
        city: v.city,
        bio: v.bio,
        portfolioUrl: v.portfolioUrl,
        profileStatus: v.profileStatus,
        verificationStatus: v.verificationStatus,
        bookingEligible: v.bookingEligible,
        verifiedAt: v.verifiedAt,
        services: v.services.map((vs) => ({
          id: vs.id,
          serviceId: vs.serviceId,
          serviceName: vs.service.name,
          categoryKey: vs.service.categoryKey,
          startingPriceMinor: vs.startingPriceMinor,
          currency: vs.currency,
          notes: vs.notes,
        })),
      }))
      .filter((v) => {
        if (city && !v.city.toLowerCase().includes(city)) return false;
        if (categoryKey) {
          const hasCat = v.services.some((s) => s.categoryKey.toLowerCase() === categoryKey);
          if (!hasCat) return false;
        }
        if (q) {
          const svcText = v.services.map((s) => `${s.serviceName} ${s.categoryKey}`).join(' ');
          const hay = `${v.businessName} ${v.city} ${v.bio} ${svcText}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    res.json({
      ok: true,
      data: {
        events,
        vendors,
        services,
        categories: BUILTIN_EVENT_CATEGORIES.map((c) => ({
          key: c.key,
          label: c.label,
          group: c.group,
          description: c.description,
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 5. PUBLIC VERIFIED VENDOR PROFILE API
// ============================================================================
seoDiscoveryRouter.get('/api/v1/public/vendors/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const vendor = await prisma.vendor.findFirst({
      where: {
        slug,
        verificationStatus: 'VERIFIED',
        isActive: true,
        profileStatus: 'COMPLETE',
      },
      include: {
        services: {
          where: { isActive: true },
          include: {
            service: {
              select: { id: true, key: true, name: true, categoryKey: true, description: true, workspaceKey: true },
            },
          },
        },
      },
    });

    if (!vendor) {
      return void res.status(404).json({
        ok: false,
        data: null,
        error: { code: 'VENDOR_NOT_FOUND', message: 'Verified public vendor profile not found.' },
      });
    }

    res.json({
      ok: true,
      data: {
        vendor: {
          id: vendor.id,
          slug: vendor.slug,
          businessName: vendor.businessName,
          city: vendor.city,
          bio: vendor.bio,
          portfolioUrl: vendor.portfolioUrl,
          verificationBreakdown: {
            profileComplete: vendor.profileStatus === 'COMPLETE',
            kycReviewedByAdmin: vendor.verificationStatus === 'VERIFIED',
            activeListing: vendor.isActive,
            bookingEligible: vendor.bookingEligible,
            verifiedAt: vendor.verifiedAt,
          },
          services: vendor.services.map((vs) => ({
            id: vs.id,
            serviceId: vs.serviceId,
            serviceKey: vs.service.key,
            serviceName: vs.service.name,
            categoryKey: vs.service.categoryKey,
            serviceDescription: vs.service.description,
            startingPriceMinor: vs.startingPriceMinor,
            currency: vs.currency,
            notes: vs.notes,
          })),
        },
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 6. OFFICIAL BRAND ENTITY KNOWLEDGE & PRODUCT TRUTH API
// ============================================================================
seoDiscoveryRouter.get('/api/v1/public/entity-knowledge', async (_req, res, next) => {
  try {
    const [publicEvents, verifiedVendors, publishedWeddings, activeServices, publishedCmsPages] = await Promise.all([
      prisma.event.count({ where: { status: 'PUBLISHED', visibility: 'PUBLIC', archivedAt: null } }),
      prisma.vendor.count({ where: { verificationStatus: 'VERIFIED', isActive: true, profileStatus: 'COMPLETE' } }),
      prisma.wedding.count({ where: { status: 'PUBLISHED', visibility: 'PUBLIC' } }),
      prisma.service.count({ where: { isActive: true } }),
      prisma.cmsPage.findMany({
        where: { status: 'PUBLISHED' },
        select: { slug: true, title: true, summary: true, body: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    res.json({
      ok: true,
      data: {
        entity: STARVNT_ENTITY_KNOWLEDGE,
        liveCounts: {
          publicEvents,
          verifiedVendors,
          publishedWeddings,
          activeServices,
        },
        publishedCmsPages,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});
