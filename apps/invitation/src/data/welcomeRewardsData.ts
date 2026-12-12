/**
 * Shared types, multilingual reviewed copy (EN / বাংলা / हिन्दी),
 * official verified Madhyamgram office constants, and service universe catalog
 * for STARVNT Welcome Rewards 3.0 — The Exclusive Unlock Experience.
 */

export type RewardsLocale = 'en' | 'bn' | 'hi';

export const OFFICIAL_STARVNT_OFFICE = {
  brandName: 'STARVNT ENTERTAINMENT',
  address: '448, Michael Nagar, Madhyamgram, Kolkata – 700133, West Bengal, India',
  landmark: 'Near Kali Mandir',
  phoneDisplay: '+91 94038 91095',
  phoneHref: 'tel:+919403891095',
  phoneLabel: 'CALL ONLY',
  websiteDisplay: 'www.starvnt.com',
  websiteHref: 'https://www.starvnt.com',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=STARVNT+ENTERTAINMENT+448+Michael+Nagar+Madhyamgram+Kolkata+700133+Near+Kali+Mandir',
  logoSrc: '/assets/aistudio/S_8ecc9e6e.jpg',
  posterSrc: '/assets/aistudio/file_0000000090588211b1dba4c419a88f87_f0e26f2c.png',
} as const;

export interface RewardOfferDto {
  id: string;
  offerKey: string;
  sortOrder: number;
  title: string;
  badgeText: string;
  tagline: string;
  category: string;
  iconKey: string;
  imageUrl: string;
  discountSummary: string;
  couponSlotLabel: string;
  couponInventory: number | null;
  remainingCount: number | null;
  available: boolean;
  isActive: boolean;
  eligibilityNotes: string;
  termsBullets: string[];
  destinations: string[];
}

export interface RewardCampaignDto {
  id: string;
  campaignKey: string;
  campaignName: string;
  campaignStatus: 'PENDING_APPROVAL' | 'ACTIVE' | 'PAUSED' | 'ENDED' | string;
  adminApproved: boolean;
  approvedAt: string | null;
  campaignStartAt: string | null;
  campaignEndAt: string | null;
  displayTimezone: string;
  headline: string;
  maximumDiscountLabel: string;
  guaranteedGiftApproved: boolean;
  officeVisitRequired: boolean;
  digitalScratchAuthorized: boolean;
  maxClaimsPerUser: number;
  totalCouponInventory: number | null;
  totalRemaining: number | null;
  claimsOpen: boolean;
  claimAvailabilityMessage: string;
  office: {
    name: string;
    address: string;
    landmark: string;
    mapsUrl: string;
    contactPhone: string;
    contactLabel: string;
    websiteUrl: string;
  };
  redemptionInstructions: string[];
  eligibilityRules: string[];
  emiInformation: {
    headline?: string;
    benefits?: string[];
    termsConfigured?: boolean;
    note?: string;
  };
  socialLinks: Record<string, string>;
  termsVersion: string;
  termsMarkdown: string;
  offers: RewardOfferDto[];
}

export interface CouponClaimDto {
  id: string;
  campaignId: string;
  offerId: string;
  userId: string;
  claimReference: string;
  qrPayloadSigned: string;
  status: string;
  assignedRewardTitle: string;
  assignedRewardNotes: string;
  digitalScratchRevealedAt: string | null;
  officeVerifiedAt: string | null;
  redeemedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  qrSvg?: string | null;
  offer: {
    id: string;
    offerKey: string;
    title: string;
    badgeText: string;
    tagline: string;
    category: string;
    couponSlotLabel: string;
    imageUrl: string;
    termsBullets?: string[];
    destinations?: string[];
  };
  campaign?: {
    id: string;
    campaignKey: string;
    campaignName: string;
    campaignStatus: string;
    officeVisitRequired: boolean;
    digitalScratchAuthorized: boolean;
    officeName: string;
    officeAddress: string;
    officeLandmark: string;
    officeMapsUrl: string;
    contactPhone: string;
    contactLabel: string;
    websiteUrl: string;
    termsVersion: string;
  };
}

export interface OfficeVisitDto {
  id: string;
  fullName: string;
  contactPhone: string;
  eventCategory: string;
  preferredVisitDate: string;
  preferredTimeSlot: string;
  interestedOfferKey: string;
  eventDate: string;
  notes: string;
  status: string;
  createdAt: string;
}

export interface ServiceUniverseCard {
  key: string;
  name: string;
  description: string;
  destinationRoute: '/discover' | '/vendors' | '/templates';
  imageUrl: string;
}

export const STARVNT_SERVICE_UNIVERSE: ServiceUniverseCard[] = [
  {
    key: 'weddings',
    name: 'Weddings',
    description: 'End-to-end Bengali, heritage, and modern luxury wedding planning, decor, and production.',
    destinationRoute: '/vendors',
    imageUrl: '/rewards/reward-wedding-package.jpg',
  },
  {
    key: 'corporate-events',
    name: 'Corporate Events',
    description: 'Annual summits, brand launches, leadership retreats, and executive gala evenings.',
    destinationRoute: '/vendors',
    imageUrl: '/campaign/starvnt-invite-free-07.png',
  },
  {
    key: 'social-celebrations',
    name: 'Social Celebrations',
    description: 'Milestone birthdays, anniversaries, rice ceremonies, and family receptions.',
    destinationRoute: '/templates',
    imageUrl: '/campaign/starvnt-invite-free-04.png',
  },
  {
    key: 'destination-events',
    name: 'Destination Events',
    description: 'Curated hospitality and celebration logistics across West Bengal and destination venues.',
    destinationRoute: '/vendors',
    imageUrl: '/rewards/reward-honeymoon-getaway.jpg',
  },
  {
    key: 'live-shows',
    name: 'Live Shows',
    description: 'Stage lighting, sound engineering, artist coordination, and crowd flow operations.',
    destinationRoute: '/discover',
    imageUrl: '/rewards/reward-stage-decor.jpg',
  },
  {
    key: 'cultural-events',
    name: 'Cultural Events',
    description: 'Festive community showcases, musical recitals, and heritage cultural programming.',
    destinationRoute: '/discover',
    imageUrl: '/rewards/reward-wedding-shoot.jpg',
  },
  {
    key: 'mice',
    name: 'MICE',
    description: 'Meetings, incentives, conferences, and exhibitions managed with structured run-sheets.',
    destinationRoute: '/vendors',
    imageUrl: '/campaign/starvnt-invite-free-07.png',
  },
  {
    key: 'virtual-events',
    name: 'Virtual Events',
    description: 'Digital guest invitations, live schedules, and remote attendee experiences across 28 languages.',
    destinationRoute: '/templates',
    imageUrl: '/campaign/starvnt-invite-free-05.png',
  },
  {
    key: 'and-more',
    name: 'And More',
    description: 'Custom curated private celebrations designed around your family and vision.',
    destinationRoute: '/vendors',
    imageUrl: '/campaign/starvnt-invite-free-06.png',
  },
];

export const TRUST_PILLARS = [
  {
    key: 'expert-planning',
    title: 'EXPERT PLANNING',
    description: 'Dedicated event architects managing timelines, budgets, and creative direction.',
    icon: 'users',
  },
  {
    key: 'trusted-vendors',
    title: 'TRUSTED VENDORS',
    description: 'Verified venues, photographers, decorators, and caterers curated by STARVNT.',
    icon: 'shield',
  },
  {
    key: 'personalised-experiences',
    title: 'PERSONALISED EXPERIENCES',
    description: 'Every ceremony, invitation, and stage theme tailored to your family story.',
    icon: 'heart',
  },
  {
    key: 'end-to-end-support',
    title: 'END-TO-END SUPPORT',
    description: 'Seamless coordination from first Madhyamgram consultation to final applause.',
    icon: 'headset',
  },
] as const;

export const REWARDS_COPY: Record<
  RewardsLocale,
  {
    welcomeKicker: string;
    welcomePrefix: string;
    welcomeFallback: string;
    welcomeSub: string;
    welcomeSupport: string;
    freeInvitePill: string;
    freeInviteNote: string;
    revealCta: string;
    skipCta: string;
    unlockHeadline: string;
    masterConcept: string;
    giftIdleTitle: string;
    giftTapLabel: string;
    giftRevealedTitle: string;
    grandSupporting: string;
    bengaliGuaranteed: string;
    bengaliConditionalFallback: string;
    officeHeadline: string;
    officeSub: string;
    finaleHeadline: string;
    finaleSub: string;
    finalCampaignLine: string;
  }
> = {
  en: {
    welcomeKicker: 'STARVNT WELCOME REWARDS · THE ROYAL REWARD REVEAL',
    welcomePrefix: 'WELCOME TO THE STARVNT FAMILY,',
    welcomeFallback: 'WELCOME TO THE STARVNT FAMILY',
    welcomeSub: 'Your Celebration Begins With Something Extraordinary.',
    welcomeSupport:
      'You came to create a beautiful free digital invitation. Now explore exclusive celebration rewards from STARVNT Entertainment.',
    freeInvitePill: '100% FREE DIGITAL INVITATION CREATION',
    freeInviteNote:
      'Your digital invitation builder is always 100% free — optional Lucky Coupon event-service offers are completely separate.',
    revealCta: 'REVEAL MY WELCOME REWARDS',
    skipCta: 'CONTINUE TO MY FREE INVITATION',
    unlockHeadline: 'Unlock Your Exclusive Celebration Rewards.',
    masterConcept: 'VISIT STARVNT. CHOOSE YOUR LUCK. CLAIM YOUR REWARD.',
    giftIdleTitle: 'SOMETHING SPECIAL AWAITS.',
    giftTapLabel: 'Tap to Open Your Gift',
    giftRevealedTitle: 'YOUR EXCLUSIVE WELCOME REWARDS',
    grandSupporting: 'Win Up To 100% OFF on Selected Services',
    bengaliGuaranteed: 'লাকি কুপনে জিতুন নিশ্চিত উপহার!',
    bengaliConditionalFallback: 'লাকি কুপনে জেনে নিন আপনার বিশেষ উপহারের সুযোগ!',
    officeHeadline: 'YOUR REWARD IS WAITING AT STARVNT.',
    officeSub: 'Visit our office, choose your Lucky Coupon and claim your exclusive reward.',
    finaleHeadline: 'YOUR CELEBRATION DESERVES MORE.',
    finaleSub: "LET'S PLAN YOUR DREAM EVENT!",
    finalCampaignLine: 'VISIT OUR OFFICE. CHOOSE YOUR LUCKY COUPON. CLAIM YOUR EXCLUSIVE REWARD.',
  },
  bn: {
    welcomeKicker: 'STARVNT ওয়েলকাম রিওয়ার্ডস · দ্য রয়্যাল রিওয়ার্ড রিভিল',
    welcomePrefix: 'STARVNT পরিবারে স্বাগতম,',
    welcomeFallback: 'STARVNT পরিবারে স্বাগতম',
    welcomeSub: 'আপনার উদ্‌যাপনের শুরু হোক অসাধারণ কিছু দিয়ে।',
    welcomeSupport:
      'আপনি এসেছেন একটি সুন্দর বিনামূল্যের ডিজিটাল নিমন্ত্রণপত্র তৈরি করতে। এবার STARVNT Entertainment-এর বিশেষ লাকি কুপন উপহার ঘুরে দেখুন।',
    freeInvitePill: '১০০% বিনামূল্যে ডিজিটাল নিমন্ত্রণপত্র তৈরি',
    freeInviteNote:
      'ডিজিটাল নিমন্ত্রণপত্র তৈরি সম্পূর্ণ বিনামূল্যে — লাকি কুপন ইভেন্ট সার্ভিস অফার সম্পূর্ণ ঐচ্ছিক।',
    revealCta: 'আমার ওয়েলকাম রিওয়ার্ড দেখুন',
    skipCta: 'ফ্রি নিমন্ত্রণপত্র তৈরি শুরু করুন',
    unlockHeadline: 'আপনার উদ্‌যাপনের জন্য বিশেষ উপহার আনলক করুন।',
    masterConcept: 'STARVNT অফিসে আসুন। নিজের লাকি কুপন বেছে নিন। উপহার সংগ্রহ করুন।',
    giftIdleTitle: 'বিশেষ কিছু আপনার অপেক্ষায়।',
    giftTapLabel: 'ট্যাপ করে উপহার খুলুন',
    giftRevealedTitle: 'আপনার বিশেষ ওয়েলকাম রিওয়ার্ডস',
    grandSupporting: 'নির্বাচিত ইভেন্ট সার্ভিসে UP TO 100% OFF জিতুন',
    bengaliGuaranteed: 'লাকি কুপনে জিতুন নিশ্চিত উপহার!',
    bengaliConditionalFallback: 'লাকি কুপনে জেনে নিন আপনার বিশেষ উপহারের সুযোগ!',
    officeHeadline: 'আপনার উপহার অপেক্ষা করছে STARVNT অফিসে।',
    officeSub: 'আমাদের মধ্যমগ্রাম অফিসে আসুন, নিজে লাকি কুপন বেছে নিন এবং উপহার সংগ্রহ করুন।',
    finaleHeadline: 'আপনার উদ্‌যাপন আরও বিশেষ কিছুর দাবিদার।',
    finaleSub: 'চলুন, আপনার স্বপ্নের অনুষ্ঠান সাজাই!',
    finalCampaignLine: 'আমাদের অফিসে আসুন। নিজের লাকি কুপন বেছে নিন। বিশেষ উপহার সংগ্রহ করুন।',
  },
  hi: {
    welcomeKicker: 'STARVNT वेलकम रिवॉर्ड्स · द रॉयल रिवॉर्ड रिवील',
    welcomePrefix: 'STARVNT परिवार में आपका स्वागत है,',
    welcomeFallback: 'STARVNT परिवार में आपका स्वागत है',
    welcomeSub: 'आपके जश्न की शुरुआत कुछ खास के साथ होती है।',
    welcomeSupport:
      'आप एक सुंदर मुफ्त डिजिटल निमंत्रण बनाने आए हैं। अब STARVNT Entertainment के खास लकी कूपन रिवॉर्ड्स भी देखें।',
    freeInvitePill: '100% मुफ्त डिजिटल निमंत्रण निर्माण',
    freeInviteNote:
      'डिजिटल निमंत्रण बनाना हमेशा 100% मुफ्त है — लकी कूपन इवेंट-सर्विस ऑफ़र पूरी तरह वैकल्पिक हैं।',
    revealCta: 'मेरे वेलकम रिवॉर्ड्स देखें',
    skipCta: 'मुफ्त निमंत्रण बनाना जारी रखें',
    unlockHeadline: 'अपने जश्न के लिए खास रिवॉर्ड्स अनलॉक करें।',
    masterConcept: 'STARVNT ऑफिस आएं। अपना लकी कूपन चुनें। रिवॉर्ड क्लेम करें।',
    giftIdleTitle: 'कुछ खास आपका इंतजार कर रहा है।',
    giftTapLabel: 'टैप करके गिफ्ट खोलें',
    giftRevealedTitle: 'आपके एक्सक्लूसिव वेलकम रिवॉर्ड्स',
    grandSupporting: 'चुनिंदा इवेंट सेवाओं पर UP TO 100% OFF जीतें',
    bengaliGuaranteed: 'লাকি কুপনে জিতুন নিশ্চিত উপহার!',
    bengaliConditionalFallback: 'লাকি কুপনে জেনে নিন আপনার বিশেষ উপহারের সুযোগ!',
    officeHeadline: 'आपका रिवॉर्ड STARVNT ऑफिस में इंतज़ार कर रहा है।',
    officeSub: 'हमारे मध्यमग्राम ऑफिस आएं, अपना लकी कूपन चुनें और अपना रिवॉर्ड क्लेम करें।',
    finaleHeadline: 'आपका जश्न कुछ और खास डिज़र्व करता है।',
    finaleSub: 'आइए, आपके सपनों का इवेंट प्लान करें!',
    finalCampaignLine: 'हमारे ऑफिस आएं। अपना लकी कूपन चुनें। एक्सक्लूसिव रिवॉर्ड क्लेम करें।',
  },
};

export const THREE_STAGE_MARBLE_JOURNEY = [
  {
    stage: '01',
    title: 'Apply or Claim Your Digital Lucky Coupon',
    detail:
      'Since you are signed into your STARVNT account, enter your existing coupon code or reserve an eligible Lucky Coupon directly into your Rewards Wallet.',
  },
  {
    stage: '02',
    title: 'Visit Our Madhyamgram Office',
    detail:
      'Bring your signed coupon pass to STARVNT ENTERTAINMENT, 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir) for in-person staff verification.',
  },
  {
    stage: '03',
    title: 'Scratch & Activate Your Eligible Gift',
    detail:
      'Authorized STARVNT staff verify your account, guide you through the physical office scratch card, and activate your verified reward terms.',
  },
] as const;

export const OFFICE_JOURNEY_STEPS = [
  {
    num: '01',
    title: 'DISCOVER',
    detail: 'Explore STARVNT Welcome Rewards online via our website, campaign post, or QR code.',
  },
  {
    num: '02',
    title: 'VISIT OFFICE',
    detail: 'Visit STARVNT ENTERTAINMENT at 448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir).',
  },
  {
    num: '03',
    title: 'CHOOSE LUCKY COUPON',
    detail: 'Review the eligible Lucky Coupon offers and personally choose your preferred coupon.',
  },
  {
    num: '04',
    title: 'OFFICE VERIFICATION',
    detail: 'Authorized STARVNT staff verify your account identity, eligibility, and coupon availability.',
  },
  {
    num: '05',
    title: 'CLAIM AT OFFICE',
    detail: 'Scratch and officially claim your chosen Lucky Coupon in person at our Madhyamgram office.',
  },
  {
    num: '06',
    title: 'REWARD ACTIVATION',
    detail: 'Your unique claim reference activates with written reward terms, validity, and redemption details.',
  },
] as const;

export const AURA_CONCIERGE_QUICK_ACTIONS = [
  { id: 'explore', label: 'Explore My Rewards', prompt: 'Explain my eligible STARVNT Welcome Rewards and current campaign status.' },
  { id: 'wedding', label: 'Wedding Package Offers', prompt: 'Tell me about the 30% to 50% OFF Full Wedding Package offer.' },
  { id: 'photography', label: 'Photography Benefits', prompt: 'How does the FREE Pre + Post Wedding Shoot offer work?' },
  { id: 'decor', label: 'Stage Decor Offer', prompt: 'What is included in the FREE Grand Entrance & Stage Decor offer?' },
  { id: 'honeymoon', label: 'Honeymoon Package', prompt: 'Explain the Special Couple Honeymoon Package for Digha, Puri, and Darjeeling.' },
  { id: 'apply_coupon', label: 'Apply Coupon Help', prompt: 'How do I apply a STARVNT coupon code or scan a coupon QR?' },
  { id: 'emi', label: 'Easy EMI Options', prompt: 'How do STARVNT Easy EMI payment options work for event bookings?' },
  { id: 'office', label: 'Plan Office Visit', prompt: 'Where is the STARVNT Madhyamgram office and how do I book a visit?' },
  { id: 'free_invite', label: 'Start Free Invitation', prompt: 'Is creating a digital invitation really 100% free without a coupon?' },
] as const;

export interface PersonalizationSummary {
  label: string;
  headlineNote: string;
  prioritizedCategories: string[];
}

export function getPersonalizationForCategory(preferredCategory?: string | null): PersonalizationSummary | null {
  if (!preferredCategory) return null;
  const normalized = preferredCategory.toLowerCase();
  if (normalized.includes('wed') || normalized.includes('engage') || normalized.includes('sangeet') || normalized.includes('haldi')) {
    return {
      label: 'Curated for Your Wedding Celebration',
      headlineNote:
        'We highlighted Full Wedding Packages, Pre + Post Wedding Shoot, Grand Stage Decor, and Honeymoon Getaways first for your celebration.',
      prioritizedCategories: ['wedding_package', 'photography', 'decor', 'honeymoon'],
    };
  }
  if (normalized.includes('corp') || normalized.includes('mice') || normalized.includes('launch') || normalized.includes('live')) {
    return {
      label: 'Tailored for Your Corporate & Live Event',
      headlineNote:
        'Explore Grand Entrance & Stage Decor, Easy EMI event booking plans, and our full Corporate, MICE & Live Show production universe.',
      prioritizedCategories: ['decor', 'photography', 'wedding_package', 'honeymoon'],
    };
  }
  if (normalized.includes('birth') || normalized.includes('baby') || normalized.includes('naming') || normalized.includes('house')) {
    return {
      label: 'Tailored for Your Family Celebration',
      headlineNote:
        'Grand Entrance & Stage Decor and event photography consultation are highlighted first — plus your digital invitation stays 100% free.',
      prioritizedCategories: ['decor', 'photography', 'wedding_package', 'honeymoon'],
    };
  }
  if (normalized.includes('anniv')) {
    return {
      label: 'Curated for Your Anniversary Milestone',
      headlineNote:
        'Couple Getaways (Digha / Puri / Darjeeling), Portrait Photography, and Grand Stage Decor are prioritized for your milestone.',
      prioritizedCategories: ['honeymoon', 'photography', 'decor', 'wedding_package'],
    };
  }
  return null;
}

export function sortOffersByPersonalization<T extends { category: string }>(
  offers: T[],
  preferredCategory?: string | null,
): T[] {
  const summary = getPersonalizationForCategory(preferredCategory);
  if (!summary) return offers;
  return [...offers].sort((a, b) => {
    const idxA = summary.prioritizedCategories.indexOf(a.category);
    const idxB = summary.prioritizedCategories.indexOf(b.category);
    const rankA = idxA === -1 ? 99 : idxA;
    const rankB = idxB === -1 ? 99 : idxB;
    return rankA - rankB;
  });
}

export function playSubtleRewardChime(enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + idx * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.09 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.09);
      osc.stop(ctx.currentTime + idx * 0.09 + 0.6);
    });
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Sound must never interrupt UX
  }
}
