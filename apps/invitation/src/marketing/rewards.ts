// src/marketing/rewards.ts
//
// Single source of truth for STARVNT Welcome Rewards marketing copy.
// Imported by:
//   - scripts/build-offer-marketing.ts  (image builder + manifest)
//   - prisma/seed-rewards.ts            (server-side OG/social copy sync)
//   - src/app/rewards/*                 (site hero, meta tags, JSON-LD)
//
// Rules honoured here:
//   • "UP TO 100% OFF" is preserved as-is (not every participant wins 100%).
//   • Physical office verification at Madhyamgram is stated clearly.
//   • "Free digital invitations remain 100% free" is repeated wherever relevant.
//   • No fabricated reviews, ratings, scarcity counters, or urgency claims.

export type BadgeStyle = 'gold' | 'maroon' | 'violet' | 'ink';

export type SocialPack = {
  caption: string;
  whatsapp: string;
  hashtags: string[];
  seoTitle: string;
  seoDescription: string;
};

export type OfferMarketing = {
  offerKey: string;
  num: string;
  outName: string;
  badge: string;
  badgeStyle: BadgeStyle;
  headline: string;
  heroGoldLines: string[];
  heroFontSize: number;
  tagline: string;
  cta: string;
  urgencyLine?: string;
  guaranteeLine?: string;
  bullets?: string[];
  destinations?: string[];
  social: SocialPack;
};

export type CampaignMarketing = {
  campaignKey: string;
  officeName: string;
  officeAddress: string;
  landmark: string;
  phone: string;
  phoneLabel: string;
  website: string;
  kicker: string;
  hero: string;
  signature: string;
  freeInviteReminder: string;
  social: SocialPack;
};

// ─────────────────────────────────────────────────────────────────────────────
// Umbrella campaign marketing
// ─────────────────────────────────────────────────────────────────────────────
export const CAMPAIGN_MARKETING: CampaignMarketing = {
  campaignKey: 'starvnt-office-lucky-coupon-2026',
  officeName: 'STARVNT ENTERTAINMENT',
  officeAddress: '448, Michael Nagar, Madhyamgram, Kolkata – 700133',
  landmark: 'Near Kali Mandir',
  phone: '+91 94038 91095',
  phoneLabel: 'CALL ONLY',
  website: 'https://www.starvnt.com',
  kicker: 'LUCKY COUPON OFFER',
  hero: 'UP TO 100% OFF',
  signature: 'Visit STARVNT. Choose Your Luck. Claim Your Reward.',
  freeInviteReminder: 'Free digital invitations stay 100% free — always.',
  social: {
    caption: [
      '🎁 STARVNT Welcome Rewards — Exclusive Office Lucky Coupon Campaign',
      '',
      'Visit our Madhyamgram office, choose your Lucky Coupon in person, and claim your reward under staff verification.',
      '',
      '✦ UP TO 100% OFF on selected event services',
      '✦ Guaranteed Lucky Coupon gift for every eligible verified office visitor',
      '✦ 4 reward categories: photography, full wedding packages, stage décor, honeymoon getaway',
      '',
      '📍 STARVNT Entertainment',
      '448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
      '📞 Call Only: +91 94038 91095',
      '🌐 starvnt.com',
      '',
      'Free digital invitations remain 100% free — participating in the coupon campaign is completely optional.',
      '',
      'Visit STARVNT. Choose Your Luck. Claim Your Reward.',
    ].join('\n'),
    whatsapp: [
      '🎁 STARVNT Welcome Rewards — Up to 100% OFF Lucky Coupon Offer',
      '',
      'Visit our Madhyamgram office to choose & claim your Lucky Coupon:',
      '📍 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
      '📞 Call Only: +91 94038 91095',
      '🌐 https://www.starvnt.com',
      '',
      'Staff verification required. Free invitations stay 100% free.',
    ].join('\n'),
    hashtags: [
      '#STARVNTRewards',
      '#LuckyCoupon',
      '#Madhyamgram',
      '#KolkataWeddings',
      '#BengaliWedding',
      '#KolkataEvents',
      '#STARVNTEntertainment',
      '#VisitSTARVNT',
    ],
    seoTitle:
      'STARVNT Welcome Rewards — Lucky Coupon Offer (Up to 100% OFF) | Madhyamgram, Kolkata',
    seoDescription:
      'Visit STARVNT Entertainment at 448 Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir) and choose your Lucky Coupon in person. Up to 100% off on selected event services. Free digital invitations stay 100% free. Call Only: +91 94038 91095.',
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Per-offer marketing (4 official offers)
// ─────────────────────────────────────────────────────────────────────────────
export const OFFER_MARKETING: OfferMarketing[] = [
  {
    offerKey: 'free-pre-post-wedding-shoot',
    num: '01',
    outName: 'starvnt-reward-01-photography.png',
    badge: 'FREE',
    badgeStyle: 'gold',
    headline: 'PRE + POST WEDDING SHOOT',
    heroGoldLines: ['FREE'],
    heroFontSize: 168,
    tagline: 'Capture Your Beautiful Journey.',
    cta: 'CLAIM AT OUR OFFICE',
    guaranteeLine: 'Complimentary on qualifying wedding bookings',
    bullets: [
      'On-location pre & post wedding shoot',
      'Written scope: duration, travel & deliverables',
      'Confirmed only after office verification',
    ],
    social: {
      caption: [
        '📸 FREE Pre + Post Wedding Shoot — Lucky Coupon 01',
        '',
        'Book a qualifying wedding photography package at our Madhyamgram office and your Pre + Post Wedding Shoot is on us.',
        '',
        '✓ On-location shoot with written deliverables',
        '✓ Exact duration, travel & logistics confirmed in writing',
        '✓ No hidden costs — full scope shared before booking',
        '',
        '📍 STARVNT Entertainment · 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
        '📞 Call Only: +91 94038 91095',
        '🌐 starvnt.com',
        '',
        'Free digital invitations stay 100% free.',
      ].join('\n'),
      whatsapp: [
        '📸 FREE Pre + Post Wedding Shoot (Lucky Coupon 01)',
        '',
        'Complimentary on qualifying wedding photography packages confirmed at our Madhyamgram office.',
        '📍 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
        '📞 Call Only: +91 94038 91095',
        '🌐 https://www.starvnt.com',
      ].join('\n'),
      hashtags: [
        '#KolkataWeddingPhotography',
        '#PreWeddingShoot',
        '#PostWeddingShoot',
        '#BengaliWedding',
        '#Madhyamgram',
        '#STARVNTRewards',
        '#LuckyCoupon',
        '#KolkataWeddings',
      ],
      seoTitle:
        'Free Pre + Post Wedding Shoot — STARVNT Lucky Coupon 01 | Kolkata',
      seoDescription:
        'Claim a complimentary Pre + Post Wedding Shoot on qualifying wedding photography packages at STARVNT Entertainment, Madhyamgram, Kolkata. Call Only: +91 94038 91095.',
    },
  },
  {
    offerKey: 'wedding-packages-30-50-off',
    num: '02',
    outName: 'starvnt-reward-02-wedding-packages.png',
    badge: '30% TO 50% OFF',
    badgeStyle: 'gold',
    headline: 'ON FULL WEDDING PACKAGES',
    heroGoldLines: ['30% – 50% OFF'],
    heroFontSize: 104,
    tagline: 'Premium Celebrations at Unbeatable Value.',
    cta: 'UNLOCK YOUR SAVINGS',
    guaranteeLine: 'Actual tier confirmed on your office scratch card',
    bullets: [
      'Applies to selected full-service wedding packages',
      'Tier verified in person at our Madhyamgram office',
      'Final pricing shared transparently in writing',
    ],
    social: {
      caption: [
        '💍 30% – 50% OFF on Full Wedding Packages — Lucky Coupon 02',
        '',
        'Save on selected full-service wedding packages curated by STARVNT Entertainment. Your savings tier is verified on the office scratch card — no guesswork, no hidden fees.',
        '',
        '✓ 30% to 50% off selected full packages',
        '✓ Written quotation with clear inclusions & exclusions',
        '✓ Retroactive discounts only with written approval',
        '',
        '📍 STARVNT Entertainment · 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
        '📞 Call Only: +91 94038 91095',
        '🌐 starvnt.com',
      ].join('\n'),
      whatsapp: [
        '💍 30% – 50% OFF Full Wedding Packages (Lucky Coupon 02)',
        '',
        'Selected full-service wedding packages. Tier verified at our Madhyamgram office.',
        '📍 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
        '📞 Call Only: +91 94038 91095',
        '🌐 https://www.starvnt.com',
      ].join('\n'),
      hashtags: [
        '#KolkataWeddingPackages',
        '#BengaliWeddingPlanning',
        '#WeddingOffersKolkata',
        '#STARVNTRewards',
        '#LuckyCoupon',
        '#Madhyamgram',
        '#GrandWedding',
        '#KolkataWeddings',
      ],
      seoTitle:
        '30%–50% OFF Full Wedding Packages — STARVNT Lucky Coupon 02 | Kolkata',
      seoDescription:
        'Save 30% to 50% on selected full wedding packages at STARVNT Entertainment, Madhyamgram, Kolkata. Tier verified on your office scratch card. Call Only: +91 94038 91095.',
    },
  },
  {
    offerKey: 'free-grand-entrance-stage-decor',
    num: '03',
    outName: 'starvnt-reward-03-stage-decor.png',
    badge: 'FREE',
    badgeStyle: 'maroon',
    headline: 'GRAND ENTRANCE & STAGE DECOR',
    heroGoldLines: ['FREE'],
    heroFontSize: 168,
    tagline: 'Make a Royal Arrival.',
    cta: 'CLAIM YOUR ROYAL DECOR',
    guaranteeLine: 'Signature STARVNT décor scope on eligible bookings',
    bullets: [
      'Approved signature entrance & stage design',
      'Custom builds & venue restrictions quoted separately',
      'Blueprint confirmed during office consultation',
    ],
    social: {
      caption: [
        '🌸 FREE Grand Entrance & Stage Decor — Lucky Coupon 03',
        '',
        'Walk into a royal arrival. Complimentary signature STARVNT grand entrance and stage décor on eligible event bookings.',
        '',
        '✓ Signature entrance + stage décor scope',
        '✓ Design blueprint confirmed during office consultation',
        '✓ Custom builds quoted separately — fully transparent',
        '',
        '📍 STARVNT Entertainment · 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
        '📞 Call Only: +91 94038 91095',
        '🌐 starvnt.com',
      ].join('\n'),
      whatsapp: [
        '🌸 FREE Grand Entrance & Stage Decor (Lucky Coupon 03)',
        '',
        'Complimentary signature entrance & stage décor on eligible bookings at STARVNT Entertainment.',
        '📍 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
        '📞 Call Only: +91 94038 91095',
        '🌐 https://www.starvnt.com',
      ].join('\n'),
      hashtags: [
        '#WeddingDecorKolkata',
        '#StageDecoration',
        '#GrandEntrance',
        '#BengaliWedding',
        '#STARVNTRewards',
        '#LuckyCoupon',
        '#Madhyamgram',
        '#RoyalWedding',
      ],
      seoTitle:
        'Free Grand Entrance & Stage Decor — STARVNT Lucky Coupon 03 | Kolkata',
      seoDescription:
        'Complimentary signature grand entrance and stage décor upgrade on eligible event bookings at STARVNT Entertainment, Madhyamgram, Kolkata. Call Only: +91 94038 91095.',
    },
  },
  {
    offerKey: 'special-couple-honeymoon-package',
    num: '04',
    outName: 'starvnt-reward-04-honeymoon.png',
    badge: 'SPECIAL',
    badgeStyle: 'violet',
    headline: 'COUPLE HONEYMOON PACKAGE',
    heroGoldLines: ['DIGHA · PURI', 'DARJEELING'],
    heroFontSize: 88,
    tagline: 'Because Every Love Story Deserves a Beautiful Getaway.',
    cta: 'PLAN YOUR GETAWAY',
    guaranteeLine: 'Curated couple privilege with written itinerary',
    destinations: ['Digha', 'Puri', 'Darjeeling'],
    bullets: [
      'Curated couple honeymoon privilege',
      'Itinerary, stay tier & travel confirmed in writing',
      'Subject to seasonal availability & booking rules',
    ],
    social: {
      caption: [
        '✈️ Couple Honeymoon Package — Lucky Coupon 04',
        '',
        'Because every love story deserves a beautiful getaway. Curated couple honeymoon privilege on qualifying wedding bookings — choose from Digha, Puri, or Darjeeling.',
        '',
        '✓ Eligible destinations: Digha · Puri · Darjeeling',
        '✓ Itinerary, hotel tier & travel inclusions confirmed in writing',
        '✓ Subject to seasonal availability',
        '',
        '📍 STARVNT Entertainment · 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
        '📞 Call Only: +91 94038 91095',
        '🌐 starvnt.com',
      ].join('\n'),
      whatsapp: [
        '✈️ Couple Honeymoon Package (Lucky Coupon 04)',
        '',
        'Curated couple honeymoon privilege on qualifying wedding bookings. Destinations: Digha · Puri · Darjeeling.',
        '📍 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
        '📞 Call Only: +91 94038 91095',
        '🌐 https://www.starvnt.com',
      ].join('\n'),
      hashtags: [
        '#HoneymoonPackage',
        '#Digha',
        '#Puri',
        '#Darjeeling',
        '#KolkataWeddings',
        '#STARVNTRewards',
        '#LuckyCoupon',
        '#CoupleGetaway',
      ],
      seoTitle:
        'Couple Honeymoon Package — STARVNT Lucky Coupon 04 | Digha · Puri · Darjeeling',
      seoDescription:
        'Special couple honeymoon package privilege for Digha, Puri, or Darjeeling on qualifying wedding bookings at STARVNT Entertainment, Madhyamgram, Kolkata. Call Only: +91 94038 91095.',
    },
  },
];

export const getOfferMarketing = (offerKey: string): OfferMarketing | undefined =>
  OFFER_MARKETING.find((o) => o.offerKey === offerKey);