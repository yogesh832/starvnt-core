import bcrypt from 'bcryptjs';
import { prisma } from '../src/server/db.ts';
import { BENGALI_WEDDING_THEMES } from '../src/server/themes.ts';

const SYSTEM_PERMISSIONS: Array<{ key: string; domain: string; description: string }> = [
  { key: 'events:read', domain: 'event', description: 'View organization events' },
  { key: 'events:write', domain: 'event', description: 'Edit event details, schedule, and media' },
  { key: 'events:publish', domain: 'event', description: 'Publish or unpublish event revisions' },
  { key: 'guests:manage', domain: 'guest', description: 'Manage guests, RSVPs, and check-ins' },
  { key: 'commerce:enquire', domain: 'commerce', description: 'Create service enquiries and accept quotes' },
  { key: 'commerce:quote', domain: 'commerce', description: 'Respond to enquiries with versioned quotations' },
  { key: 'finance:read', domain: 'finance', description: 'View booking orders and financial ledger' },
  { key: 'finance:verify', domain: 'finance', description: 'Verify offline payments and process refunds' },
  { key: 'operations:manage', domain: 'operations', description: 'Manage tasks, incidents, and check-in overrides' },
  { key: 'aura:propose', domain: 'aura', description: 'Chat with AURA+ and create structured proposals' },
  { key: 'aura:approve', domain: 'aura', description: 'Approve and execute AURA+ proposals via Core API' },
  { key: 'admin:rbac', domain: 'admin', description: 'Manage roles, permissions, and organization governance' },
  { key: 'admin:vendors', domain: 'admin', description: 'Verify vendor KYC and manage service catalog' },
  { key: 'admin:cms', domain: 'admin', description: 'Manage CMS pages and platform settings' },
];

const SYSTEM_ROLES: Array<{ key: string; label: string; description: string; permissions: string[] }> = [
  {
    key: 'SUPER_ADMIN',
    label: 'Super Administrator',
    description: 'Full platform governance across all domains',
    permissions: SYSTEM_PERMISSIONS.map((p) => p.key),
  },
  {
    key: 'HOST_OWNER',
    label: 'Host Owner',
    description: 'Owns events, bookings, guest lists, and AURA+ approvals',
    permissions: [
      'events:read',
      'events:write',
      'events:publish',
      'guests:manage',
      'commerce:enquire',
      'finance:read',
      'operations:manage',
      'aura:propose',
      'aura:approve',
    ],
  },
  {
    key: 'EVENT_PLANNER',
    label: 'Event Planner',
    description: 'Coordinates schedules, guests, vendor enquiries, and operations',
    permissions: [
      'events:read',
      'events:write',
      'guests:manage',
      'commerce:enquire',
      'operations:manage',
      'aura:propose',
    ],
  },
  {
    key: 'VENDOR_OWNER',
    label: 'Vendor Partner',
    description: 'Manages vendor profile, quotations, confirmed bookings, and unlocked workspaces',
    permissions: ['commerce:quote', 'finance:read', 'operations:manage'],
  },
  {
    key: 'OPERATIONS_STAFF',
    label: 'Operations & Check-In Staff',
    description: 'Executes day-of check-ins, pass verification, and incident logging',
    permissions: ['events:read', 'guests:manage', 'operations:manage'],
  },
];

const ENTITLEMENT_RULES: Array<{
  serviceCategoryKey: string;
  workspaceKey: string;
  label: string;
  description: string;
}> = [
  {
    serviceCategoryKey: 'photography',
    workspaceKey: 'workspace:vendor_photography',
    label: 'Photography & Film Workspace',
    description: 'Unlocks shot-list coordination, album delivery, and photographer brief management upon confirmed booking.',
  },
  {
    serviceCategoryKey: 'catering',
    workspaceKey: 'workspace:vendor_catering',
    label: 'Catering & Culinary Workspace',
    description: 'Unlocks menu planning, confirmed dietary headcount sync, and tasting notes upon confirmed booking.',
  },
  {
    serviceCategoryKey: 'decor',
    workspaceKey: 'workspace:vendor_decor',
    label: 'Decor & Scenography Workspace',
    description: 'Unlocks floral/lighting floorplans and setup run-sheets upon confirmed booking.',
  },
  {
    serviceCategoryKey: 'entertainment',
    workspaceKey: 'workspace:vendor_entertainment',
    label: 'Entertainment & Stage Workspace',
    description: 'Unlocks artist tech-riders, cue sheets, and soundcheck scheduling upon confirmed booking.',
  },
  {
    serviceCategoryKey: 'venue',
    workspaceKey: 'workspace:vendor_venue',
    label: 'Venue & Hospitality Workspace',
    description: 'Unlocks hall allocation, room blocks, and load-in logistics upon confirmed booking.',
  },
  {
    serviceCategoryKey: 'production',
    workspaceKey: 'workspace:vendor_production',
    label: 'AV & Event Production Workspace',
    description: 'Unlocks stage production cues, AV specs, and live incident sync upon confirmed booking.',
  },
];

const DEFAULT_PROMPTS = [
  {
    key: 'aura_command_center',
    version: 1,
    model: 'gemini-4-hydrogen',
    systemPrompt:
      'You are AURA+ Command Center for STARVNT EventVerse AI. Ground every response strictly in the real event facts provided. Never invent names, dates, vendors, prices, or metrics. When proposing actionable changes (schedule items, tasks, welcome copy, campaign drafts, or vendor enquiry briefs), emit structured proposals for explicit human approval—never claim an action has been executed until the host approves it.',
  },
  {
    key: 'aura_concierge',
    version: 1,
    model: 'gemini-4-hydrogen',
    systemPrompt:
      'You are AURA+ Event Concierge. Answer guest questions strictly from the approved published snapshot. If a detail is missing, politely state that the organizer has not published it yet.',
  },
];

/**
 * Production Seed Script
 * - Seeds ONLY system definitions: 8 Bengali Wedding Themes, RBAC Roles/Permissions,
 *   Booking-Based Entitlement Rules, and default AURA+ prompt versions.
 * - Optionally initializes a Super Admin if ADMIN_BOOTSTRAP_EMAIL & ADMIN_BOOTSTRAP_PASSWORD are set.
 * - STRICT ZERO-FAKE-DATA RULE: Never seeds fictional clients, vendors, events, bookings, RSVPs, or analytics.
 */
export async function runSeed() {
  for (const theme of BENGALI_WEDDING_THEMES) {
    await prisma.weddingTheme.upsert({
      where: { key: theme.key },
      update: {
        nameBn: theme.nameBn,
        nameEn: theme.nameEn,
        descriptionBn: theme.descriptionBn,
        descriptionEn: theme.descriptionEn,
        paletteJson: JSON.stringify(theme.palette),
        motifStyle: theme.motifStyle,
        sortOrder: theme.sortOrder,
      },
      create: {
        key: theme.key,
        nameBn: theme.nameBn,
        nameEn: theme.nameEn,
        descriptionBn: theme.descriptionBn,
        descriptionEn: theme.descriptionEn,
        paletteJson: JSON.stringify(theme.palette),
        motifStyle: theme.motifStyle,
        sortOrder: theme.sortOrder,
        isActive: true,
      },
    });
  }

  // Seed System Permissions & Roles (RBAC)
  const permIdByKey = new Map<string, string>();
  for (const p of SYSTEM_PERMISSIONS) {
    const rec = await prisma.permission.upsert({
      where: { key: p.key },
      update: { domain: p.domain, description: p.description },
      create: p,
    });
    permIdByKey.set(p.key, rec.id);
  }

  for (const r of SYSTEM_ROLES) {
    const roleRec = await prisma.role.upsert({
      where: { key: r.key },
      update: { label: r.label, description: r.description, isSystem: true },
      create: { key: r.key, label: r.label, description: r.description, isSystem: true },
    });
    for (const permKey of r.permissions) {
      const permId = permIdByKey.get(permKey);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: roleRec.id, permissionId: permId } },
          update: {},
          create: { roleId: roleRec.id, permissionId: permId },
        });
      }
    }
  }

  // Seed Booking-Based Service Entitlement Rules
  for (const rule of ENTITLEMENT_RULES) {
    await prisma.entitlementRule.upsert({
      where: { serviceCategoryKey: rule.serviceCategoryKey },
      update: {
        workspaceKey: rule.workspaceKey,
        label: rule.label,
        description: rule.description,
      },
      create: {
        ...rule,
        requiresConfirmedBooking: true,
        isActive: true,
      },
    });
  }

  // Seed Default AURA+ Prompt Versions
  for (const pv of DEFAULT_PROMPTS) {
    await prisma.promptVersion.upsert({
      where: { key_version: { key: pv.key, version: pv.version } },
      update: {},
      create: pv,
    });
  }

  // Seed Default Crawler Policy (Search & AI Discovery allowed; Model Training disabled by default)
  await prisma.crawlerPolicySetting.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      allowSearchCrawlers: true,
      allowAiSearchCrawlers: true,
      allowAiTrainingCrawlers: false,
      customDisallowPathsJson: '[]',
    },
  });

  // Seed System Reference Discovery Platform Register (honest NOT_STARTED status — zero fake claims)
  const DISCOVERY_PLATFORMS = [
    {
      key: 'google-search',
      name: 'Google Search & AI Overviews',
      parentCompany: 'Google',
      category: 'SEARCH_ENGINE',
      operatingStatus: 'ACTIVE',
      priority: 'P0',
      countries: 'Global / India (Primary)',
      crawlerName: 'Googlebot / Google-Extended',
      robotsControl: 'Allow Googlebot; control training separately via Google-Extended',
      visibilityGap: 'Verify Search Console property & submit live sitemap.xml',
      recommendedAction: 'Publish verified vendor profiles, Kolkata event guides & valid Schema.org JSON-LD',
      officialDocsUrl: 'https://developers.google.com/search/docs',
    },
    {
      key: 'google-maps-gbp',
      name: 'Google Business Profile & Maps',
      parentCompany: 'Google',
      category: 'MAPS_LOCAL',
      operatingStatus: 'ACTIVE',
      priority: 'P0',
      countries: 'Kolkata / West Bengal / India',
      crawlerName: 'Local Business Entity',
      robotsControl: 'Direct verification via Business Profile',
      visibilityGap: 'Verify eligible Kolkata service-area business profile without fake branches',
      recommendedAction: 'Maintain canonical NAP, authentic categories, and genuine customer reviews',
      officialDocsUrl: 'https://www.google.com/business/',
    },
    {
      key: 'bing-copilot',
      name: 'Microsoft Bing & Copilot Search',
      parentCompany: 'Microsoft',
      category: 'SEARCH_ENGINE',
      operatingStatus: 'ACTIVE',
      priority: 'P0',
      countries: 'Global / India',
      crawlerName: 'Bingbot',
      robotsControl: 'Allow Bingbot; supports IndexNow & Bing Webmaster Tools',
      visibilityGap: 'Register domain in Bing Webmaster Tools and enable IndexNow notifications',
      recommendedAction: 'Submit XML sitemap and monitor Bing AI Performance citations',
      officialDocsUrl: 'https://www.bing.com/webmasters',
    },
    {
      key: 'chatgpt-search',
      name: 'ChatGPT Search',
      parentCompany: 'OpenAI',
      category: 'AI_SEARCH',
      operatingStatus: 'ACTIVE',
      priority: 'P0',
      countries: 'Global / India',
      crawlerName: 'OAI-SearchBot / ChatGPT-User (Training: GPTBot)',
      robotsControl: 'Allow OAI-SearchBot & ChatGPT-User independently of GPTBot',
      visibilityGap: 'Establish clear public entity documentation and credible third-party citations',
      recommendedAction: 'Run monthly repeatable Kolkata & India event discovery prompts',
      officialDocsUrl: 'https://platform.openai.com/docs/bots',
    },
    {
      key: 'google-gemini',
      name: 'Google Gemini & AI Mode',
      parentCompany: 'Google',
      category: 'AI_ASSISTANT',
      operatingStatus: 'ACTIVE',
      priority: 'P0',
      countries: 'Global / India',
      crawlerName: 'Googlebot / Google-Extended',
      robotsControl: 'Search grounding uses Google Search index',
      visibilityGap: 'Build clear entity graph, structured Event/Service data, and verified guides',
      recommendedAction: 'Test English, Bengali, and Hindi event planning prompts monthly',
      officialDocsUrl: 'https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers',
    },
    {
      key: 'perplexity',
      name: 'Perplexity Answer Engine',
      parentCompany: 'Perplexity AI',
      category: 'AI_SEARCH',
      operatingStatus: 'ACTIVE',
      priority: 'P0',
      countries: 'Global / India',
      crawlerName: 'PerplexityBot / Perplexity-User',
      robotsControl: 'Allow PerplexityBot on public discovery & guide pages',
      visibilityGap: 'Publish original Kolkata wedding & event budget studies worthy of citation',
      recommendedAction: 'Keep /about, /guides, and /llms.txt factual and up to date',
      officialDocsUrl: 'https://docs.perplexity.ai/guides/bots',
    },
    {
      key: 'claude-search',
      name: 'Claude Web Search',
      parentCompany: 'Anthropic',
      category: 'AI_ASSISTANT',
      operatingStatus: 'ACTIVE',
      priority: 'P1',
      countries: 'Global / India',
      crawlerName: 'Claude-SearchBot / Claude-User (Training: ClaudeBot)',
      robotsControl: 'Allow Claude-SearchBot separately from ClaudeBot training crawler',
      visibilityGap: 'Ensure clean SSR HTML extraction without client-only barriers',
      recommendedAction: 'Audit brand summary accuracy in quarterly AI visibility tests',
      officialDocsUrl: 'https://support.anthropic.com/',
    },
    {
      key: 'brave-search',
      name: 'Brave Search & AI Answers',
      parentCompany: 'Brave',
      category: 'SEARCH_ENGINE',
      operatingStatus: 'ACTIVE',
      priority: 'P1',
      countries: 'Global',
      crawlerName: 'Bravebot',
      robotsControl: 'Standard robots.txt + independent web index',
      visibilityGap: 'Maintain clean canonical links and public XML sitemap',
      recommendedAction: 'Monitor organic visibility alongside Google and Bing',
      officialDocsUrl: 'https://search.brave.com/',
    },
    {
      key: 'apple-maps',
      name: 'Apple Business Connect & Siri',
      parentCompany: 'Apple',
      category: 'MAPS_LOCAL',
      operatingStatus: 'ACTIVE',
      priority: 'P1',
      countries: 'Global / India',
      crawlerName: 'Applebot / Applebot-Extended',
      robotsControl: 'Allow Applebot; separate training via Applebot-Extended',
      visibilityGap: 'Verify Apple Business Connect eligibility when commercial office is finalized',
      recommendedAction: 'Keep canonical contact and service area aligned with Google Business Profile',
      officialDocsUrl: 'https://businessconnect.apple.com/',
    },
    {
      key: 'instagram-youtube',
      name: 'Instagram & YouTube Visual Discovery',
      parentCompany: 'Meta / Google',
      category: 'SOCIAL_SEARCH',
      operatingStatus: 'ACTIVE',
      priority: 'P0',
      countries: 'Kolkata / India / Global',
      crawlerName: 'Social Search Native',
      robotsControl: 'Platform-native searchable profiles & captioned video',
      visibilityGap: 'Publish real Kolkata vendor stories and behind-the-scenes event walkthroughs',
      recommendedAction: 'Link verified public STARVNT vendor showcases and guides from bio & video descriptions',
      officialDocsUrl: 'https://creators.instagram.com/',
    },
    {
      key: 'duckduckgo',
      name: 'DuckDuckGo Search',
      parentCompany: 'DuckDuckGo',
      category: 'SEARCH_ENGINE',
      operatingStatus: 'ACTIVE',
      priority: 'P2',
      countries: 'Global',
      crawlerName: 'DuckDuckBot (uses Bing + own crawler)',
      robotsControl: 'Allow DuckDuckBot and Bingbot',
      visibilityGap: 'Indirectly served via Bing indexing and clean technical SEO',
      recommendedAction: 'Track via Bing Webmaster Tools hygiene',
      officialDocsUrl: 'https://duckduckgo.com/duckduckgo-help-pages/',
    },
    {
      key: 'regional-intl',
      name: 'International Engines (Naver / Yahoo Japan / Seznam / Yandex)',
      parentCompany: 'Regional Operators',
      category: 'SEARCH_ENGINE',
      operatingStatus: 'ACTIVE_REGIONAL',
      priority: 'WATCHLIST',
      countries: 'Korea, Japan, Czechia, CIS',
      crawlerName: 'Regional Crawlers',
      robotsControl: 'Evaluate per country before market entry',
      visibilityGap: 'Not prioritized until Kolkata & India marketplace liquidity is validated',
      recommendedAction: 'Keep on Watchlist; activate only upon validated international expansion',
      officialDocsUrl: 'https://starvnt.com/about',
    },
  ];

  for (const dp of DISCOVERY_PLATFORMS) {
    await prisma.discoveryPlatformEntry.upsert({
      where: { key: dp.key },
      update: {
        name: dp.name,
        parentCompany: dp.parentCompany,
        category: dp.category,
        operatingStatus: dp.operatingStatus,
        crawlerName: dp.crawlerName,
        robotsControl: dp.robotsControl,
        officialDocsUrl: dp.officialDocsUrl,
      },
      create: dp,
    });
  }

  const bootstrapEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const bootstrapPass = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  if (bootstrapEmail && bootstrapPass && bootstrapPass.length >= 8) {
    const existing = await prisma.user.findUnique({ where: { email: bootstrapEmail } });
    if (!existing) {
      const passwordHash = await bcrypt.hash(bootstrapPass, 12);
      await prisma.user.create({
        data: {
          name: 'StarVnt Super Admin',
          email: bootstrapEmail,
          passwordHash,
          role: 'SUPER_ADMIN',
          emailVerified: true,
        },
      });
    }
  }

  // Seed Official STARVNT Welcome Rewards — Madhyamgram Physical Office Lucky Coupon Campaign
  // Starts in PENDING_APPROVAL so office-based claims open only after Super Admin approval & activation.
  const OFFICIAL_OFFICE_ADDRESS = '448, Michael Nagar, Madhyamgram, Kolkata – 700133, West Bengal, India';
  const OFFICIAL_OFFICE_LANDMARK = 'Near Kali Mandir';
  const OFFICIAL_MAPS_URL =
    'https://www.google.com/maps/search/?api=1&query=STARVNT+ENTERTAINMENT+448+Michael+Nagar+Madhyamgram+Kolkata+700133+Near+Kali+Mandir';

  const seededCampaign = await prisma.rewardCampaign.upsert({
    where: { campaignKey: 'starvnt-office-lucky-coupon-2026' },
    update: {
      officeName: 'STARVNT ENTERTAINMENT',
      officeAddress: OFFICIAL_OFFICE_ADDRESS,
      officeLandmark: OFFICIAL_OFFICE_LANDMARK,
      officeMapsUrl: OFFICIAL_MAPS_URL,
      contactPhone: '+91 94038 91095',
      contactLabel: 'CALL ONLY',
      websiteUrl: 'https://www.starvnt.com',
    },
    create: {
      campaignKey: 'starvnt-office-lucky-coupon-2026',
      campaignName: 'STARVNT Welcome Rewards — Exclusive Office Lucky Coupon Campaign',
      campaignStatus: 'PENDING_APPROVAL',
      adminApproved: false,
      displayTimezone: 'Asia/Kolkata',
      headline: 'UP TO 100% OFF — LUCKY COUPON OFFER',
      maximumDiscountLabel: 'UP TO 100% OFF',
      guaranteedGiftApproved: true,
      officeVisitRequired: true,
      digitalScratchAuthorized: false,
      maxClaimsPerUser: 1,
      totalCouponInventory: null,
      officeName: 'STARVNT ENTERTAINMENT',
      officeAddress: OFFICIAL_OFFICE_ADDRESS,
      officeLandmark: OFFICIAL_OFFICE_LANDMARK,
      officeMapsUrl: OFFICIAL_MAPS_URL,
      contactPhone: '+91 94038 91095',
      contactLabel: 'CALL ONLY',
      websiteUrl: 'https://www.starvnt.com',
      redemptionInstructionsJson: JSON.stringify([
        'Step 1 — Discover STARVNT Welcome Rewards through the official website, campaign post, or QR code.',
        'Step 2 — Visit the STARVNT Entertainment physical office at 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir).',
        'Step 3 — Explore the eligible Lucky Coupons and personally choose your preferred coupon.',
        'Step 4 — Authorized STARVNT staff verify your account identity, eligibility, and coupon availability at the office.',
        'Step 5 — Scratch & officially claim your selected Lucky Coupon at the office.',
        'Step 6 — Your unique claim reference is activated with applicable reward terms, validity, and redemption instructions.',
      ]),
      eligibilityRulesJson: JSON.stringify([
        'Open to registered STARVNT accounts; free digital invitation creation remains 100% free regardless of coupon participation.',
        'Physical visit to STARVNT Entertainment, 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir) is required for verification and scratch-card reward activation.',
        'One active Lucky Coupon claim per eligible customer per campaign.',
        'All discounts ("UP TO 100% OFF") apply strictly on selected event services subject to staff verification and approved booking conditions.',
        'Customers choose their preferred eligible Lucky Coupon personally; final redemption requires authorized STARVNT staff approval.',
      ]),
      emiInformationJson: JSON.stringify({
        headline: 'Book Your Event in Easy EMI',
        benefits: ['Flexible Plans', 'Hassle-Free Process', 'Make Your Dream Event Reality'],
        termsConfigured: false,
        note: 'Easy EMI eligibility, installment schedules, and partner terms are shared individually during your Madhyamgram office consultation. Financing approval is subject to verification.',
      }),
      socialLinksJson: JSON.stringify({
        website: 'https://www.starvnt.com',
      }),
      termsVersion: 'v1.0',
      termsMarkdown: [
        '## Campaign Organizer',
        'STARVNT ENTERTAINMENT — 448, Michael Nagar, Madhyamgram, Kolkata – 700133, West Bengal, India (Landmark: Near Kali Mandir). Call Only: +91 94038 91095.',
        '',
        '## Free Digital Invitations Remain Independent',
        'Creating, editing, previewing, and publishing digital invitations on STARVNT INVITE is 100% free with a free account. Participating in the Lucky Coupon Offer or purchasing event services is completely optional.',
        '',
        '## Office Visit & Verification Policy',
        'This is an exclusive physical office campaign ("Visit STARVNT. Choose Your Luck. Claim Your Reward."). Eligible customers personally choose their Lucky Coupon, visit the Madhyamgram office for staff identity and availability verification, and complete scratch-card reward activation in person.',
        '',
        '## Guaranteed Gift & Selected Services Disclosure',
        'Every eligible verified office visitor receives an approved Lucky Coupon gift under campaign rules. "UP TO 100% OFF" applies solely to selected services and specific booking scopes confirmed by authorized STARVNT staff; not every participant receives a 100% discount.',
        '',
        '## Claim Restrictions & Anti-Abuse',
        'Limited to one active claim per registered user per campaign. Coupon claim references are non-transferable, non-cashable, and require authorized staff confirmation before redemption. Duplicate claims and unauthorized redemptions are automatically blocked.',
      ].join('\n'),
    },
  });

  const OFFICIAL_OFFERS = [
    {
      offerKey: 'free-pre-post-wedding-shoot',
      sortOrder: 1,
      title: 'Pre + Post Wedding Shoot',
      badgeText: 'FREE',
      tagline: 'Capture Your Beautiful Journey',
      category: 'photography',
      iconKey: 'camera',
      imageUrl: '/rewards/reward-wedding-shoot.jpg',
      discountSummary: 'Complimentary Pre + Post Wedding Shoot benefit on qualifying wedding bookings',
      couponSlotLabel: 'Lucky Coupon 01 — Photography Privilege',
      couponInventory: null,
      eligibilityNotes:
        'Applicable on qualifying full wedding photography/event packages confirmed at the Madhyamgram office. Exact shoot duration, location logistics, travel expenses, and deliverables are finalized in writing prior to booking.',
      termsBulletsJson: JSON.stringify([
        'Valid only on selected eligible wedding packages confirmed by STARVNT Entertainment.',
        'Shoot location, duration, travel costs, and deliverable counts are confirmed during your office consultation — never assumed.',
        'Requires verified office Lucky Coupon activation before booking confirmation.',
      ]),
      destinationsJson: JSON.stringify([]),
    },
    {
      offerKey: 'wedding-packages-30-50-off',
      sortOrder: 2,
      title: 'On Full Wedding Packages',
      badgeText: '30% TO 50% OFF',
      tagline: 'Premium Celebrations at Unbeatable Value',
      category: 'wedding_package',
      iconKey: 'percent',
      imageUrl: '/rewards/reward-wedding-package.jpg',
      discountSummary: '30% to 50% savings on selected full-service wedding packages',
      couponSlotLabel: 'Lucky Coupon 02 — Grand Wedding Savings',
      couponInventory: null,
      eligibilityNotes:
        'Discount tier (30% to 50% OFF) depends on the verified office scratch card and selected full wedding package scope. Exclusions and final pricing are shared transparently in your written STARVNT quotation.',
      termsBulletsJson: JSON.stringify([
        'Applies strictly to selected full wedding packages curated by STARVNT Entertainment.',
        'Actual discount percentage within the 30%–50% range is verified at our Madhyamgram office.',
        'Cannot be combined retroactively with already-confirmed bookings unless approved in writing.',
      ]),
      destinationsJson: JSON.stringify([]),
    },
    {
      offerKey: 'free-grand-entrance-stage-decor',
      sortOrder: 3,
      title: 'Grand Entrance & Stage Decor',
      badgeText: 'FREE',
      tagline: 'Make a Royal Arrival',
      category: 'decor',
      iconKey: 'flower',
      imageUrl: '/rewards/reward-stage-decor.jpg',
      discountSummary: 'Complimentary signature grand entrance & stage decor upgrade on eligible event bookings',
      couponSlotLabel: 'Lucky Coupon 03 — Royal Decor Privilege',
      couponInventory: null,
      eligibilityNotes:
        'Covers approved standard STARVNT signature grand entrance and stage decor scope on eligible bookings. Custom architectural builds, venue restrictions, or third-party floral upgrades are quoted separately.',
      termsBulletsJson: JSON.stringify([
        'Applies to approved signature entrance and stage decor designs within qualifying bookings.',
        'Does not imply unlimited custom fabrication or unrestricted third-party venue additions.',
        'Exact design blueprint and venue feasibility are confirmed during office consultation.',
      ]),
      destinationsJson: JSON.stringify([]),
    },
    {
      offerKey: 'special-couple-honeymoon-package',
      sortOrder: 4,
      title: 'Couple Honeymoon Package',
      badgeText: 'SPECIAL',
      tagline: 'Because Every Love Story Deserves a Beautiful Getaway',
      category: 'honeymoon',
      iconKey: 'plane',
      imageUrl: '/rewards/reward-honeymoon-getaway.jpg',
      discountSummary: 'Special couple honeymoon getaway benefit for Digha, Puri, or Darjeeling',
      couponSlotLabel: 'Lucky Coupon 04 — Couple Getaway Privilege',
      couponInventory: null,
      eligibilityNotes:
        'Curated couple honeymoon package privilege for Digha, Puri, or Darjeeling. Exact itinerary, stay category, travel inclusions, blackout dates, and qualifying booking criteria are confirmed at our Madhyamgram office.',
      termsBulletsJson: JSON.stringify([
        'Eligible destinations under this campaign: Digha, Puri, and Darjeeling.',
        'Specific hotel tier, transport, meal inclusions, and travel dates are confirmed in writing after office verification.',
        'Subject to seasonal availability and qualifying wedding package booking rules.',
      ]),
      destinationsJson: JSON.stringify(['Digha', 'Puri', 'Darjeeling']),
    },
  ];

  for (const offer of OFFICIAL_OFFERS) {
    await prisma.rewardOffer.upsert({
      where: {
        campaignId_offerKey: {
          campaignId: seededCampaign.id,
          offerKey: offer.offerKey,
        },
      },
      update: {
        sortOrder: offer.sortOrder,
        imageUrl: offer.imageUrl,
        destinationsJson: offer.destinationsJson,
      },
      create: {
        campaignId: seededCampaign.id,
        ...offer,
      },
    });
  }

  return {
    themesSeeded: BENGALI_WEDDING_THEMES.length,
    rolesSeeded: SYSTEM_ROLES.length,
    entitlementRulesSeeded: ENTITLEMENT_RULES.length,
    discoveryPlatformsSeeded: DISCOVERY_PLATFORMS.length,
    rewardOffersSeeded: OFFICIAL_OFFERS.length,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSeed()
    .then((res) => {
      console.log(
        `STARVNT EventVerse AI initialized: ${res.themesSeeded} themes, ${res.rolesSeeded} RBAC roles, ${res.entitlementRulesSeeded} entitlement rules, ${res.discoveryPlatformsSeeded} discovery platforms ready (zero fake data).`
      );
      return prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
