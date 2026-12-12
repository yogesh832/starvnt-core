/**
 * Single Source of Truth for the STARVNT INVITE Continuous Cinematic Experience
 * (Screens 01–05): multilingual copy, fictional public sample invitations,
 * validated campaign personalization, and deduplicated consent-aware analytics.
 */

import {
  hasAnalyticsConsent,
  trackInvitationPreview,
  trackViewContent,
} from '../analytics/analytics';
import { pushToDataLayer } from '../analytics/googleTagManager';
import { sanitizePayload } from '../analytics/events';

export type CinematicLocale = 'en' | 'bn' | 'hi';

export interface CampaignAttribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  preferredEventKey?: string;
  preferredLocale?: CinematicLocale;
}

export interface SampleScheduleItem {
  id: string;
  timeLabel: string;
  dateLabel: string;
  title: Record<CinematicLocale, string>;
  subtitle: Record<CinematicLocale, string>;
  dressCode: Record<CinematicLocale, string>;
  venue: string;
}

export interface SampleGalleryCard {
  id: string;
  caption: Record<CinematicLocale, string>;
  imageUrl: string;
  accent: string;
}

export interface CinematicSampleInvitation {
  sampleId: string;
  eventCategoryKey: string;
  templateId: string;
  supportedLanguages: CinematicLocale[];
  isFallbackSample?: boolean;
  demoModeLabel: string;
  categoryTitle: Record<CinematicLocale, string>;
  worldHeadline: Record<CinematicLocale, string>;
  worldSupporting: Record<CinematicLocale, string>;
  worldCtaLabel: string;
  coverKicker: Record<CinematicLocale, string>;
  coverTitle: Record<CinematicLocale, string>;
  initials: string;
  hostNames: Record<CinematicLocale, string>;
  eventDateDisplay: Record<CinematicLocale, string>;
  startIsoUtc: string;
  endIsoUtc: string;
  timezone: string;
  welcomeMessage: Record<CinematicLocale, string>;
  storyTitle: Record<CinematicLocale, string>;
  storyBody: Record<CinematicLocale, string>;
  venueName: string;
  venueAddress: string;
  venueCity: string;
  mapQuery: string;
  sampleShareSlug: string;
  heroVisualUrl: string;
  palette: {
    bg: string;
    surface: string;
    accent: string;
    accentSoft: string;
    ink: string;
    muted: string;
    border: string;
  };
  schedule: SampleScheduleItem[];
  gallery: SampleGalleryCard[];
}

export const REFERENCE_MEDIA = {
  screen01Hero: '/assets/aistudio/Gemini_Generated_Image_i3ba04i3ba04i3ba_734b0ff1.png',
  screen02Reveal: '/assets/aistudio/Gemini_Generated_Image_cng8e9cng8e9cng8_bfd1934c.png',
  screen03Universe: '/assets/aistudio/Gemini_Generated_Image_j6pethj6pethj6pe_827f71a8.png',
  weddingPoster: '/campaign/starvnt-invite-free-02.png',
  birthdayPoster: '/campaign/starvnt-invite-free-04.png',
  anniversaryPoster: '/campaign/starvnt-invite-free-06.png',
  corporatePoster: '/campaign/starvnt-invite-free-07.png',
  multilingualPoster: '/campaign/starvnt-invite-free-05.png',
  auraPoster: '/campaign/starvnt-invite-free-08.png',
} as const;

export const CINEMATIC_SAMPLES: Record<string, CinematicSampleInvitation> = {
  wedding: {
    sampleId: 'sample-royal-bengal-wedding',
    eventCategoryKey: 'wedding',
    templateId: 'royal-bengal-gold',
    supportedLanguages: ['en', 'bn', 'hi'],
    demoModeLabel: 'INTERACTIVE SAMPLE INVITATION',
    categoryTitle: {
      en: 'WEDDINGS',
      bn: 'বিবাহ অনুষ্ঠান',
      hi: 'शादी समारोह',
    },
    worldHeadline: {
      en: 'WHERE FOREVER BEGINS.',
      bn: 'যেখান থেকে চিরদিনের শুরু।',
      hi: 'जहाँ से उम्र भर की शुरुआत होती है।',
    },
    worldSupporting: {
      en: 'Create an unforgettable beginning to your forever.',
      bn: 'আপনার জীবনের সবচেয়ে সুন্দর অধ্যায়ের শুরু হোক আভিজাত্যে।',
      hi: 'अपने नए सफर की शुरुआत को अविस्मरणीय बनाएं।',
    },
    worldCtaLabel: 'CREATE WEDDING INVITATION — FREE',
    coverKicker: {
      en: 'SHUBHO BIBAHO',
      bn: 'শুভ বিবাহ',
      hi: 'शुभ विवाह',
    },
    coverTitle: {
      en: 'The Wedding Celebration',
      bn: 'শুভ বিবাহের সাদর আমন্ত্রণ',
      hi: 'शाही विवाह उत्सव',
    },
    initials: 'A & I',
    hostNames: {
      en: 'Arjun & Ishita',
      bn: 'অর্জুন ও ঈশিতা',
      hi: 'अर्जुन और इशिता',
    },
    eventDateDisplay: {
      en: 'Sunday, 21 February 2027',
      bn: 'রবিবার, ২১ ফেব্রুয়ারি ২০২৭',
      hi: 'रविवार, 21 फ़रवरी 2027',
    },
    startIsoUtc: '2027-02-21T13:00:00.000Z', // 6:30 PM IST (Asia/Kolkata)
    endIsoUtc: '2027-02-21T18:00:00.000Z',
    timezone: 'Asia/Kolkata',
    welcomeMessage: {
      en: 'With the blessings of our families, we warmly invite you to celebrate our union beneath the heritage arches of Kolkata.',
      bn: 'গুরুজনদের আশীর্বাদ ও পরিবারের ভালোবাসা নিয়ে আমাদের শুভ বিবাহ অনুষ্ঠানে আপনার সাদর উপস্থিতি একান্তভাবে কাম্য।',
      hi: 'बड़ों के आशीर्वाद और परिवार के स्नेह के साथ हम आपको कोलकाता में हमारे विवाह उत्सव में सादर आमंत्रित करते हैं।',
    },
    storyTitle: {
      en: 'From Park Street Coffee to Forever',
      bn: 'পার্ক স্ট্রিটের এক বিকেল থেকে চিরদিন',
      hi: 'एक मुलाक़ात से उम्र भर का साथ',
    },
    storyBody: {
      en: 'What began over monsoon filter coffee and shared books in South Kolkata blossomed into a lifelong promise surrounded by music, family, and timeless Bengali traditions.',
      bn: 'বর্ষার এক বিকেলে বই আর কফির আড্ডা থেকে শুরু হওয়া বন্ধুত্ব আজ দুটি পরিবারের আনন্দের মিলনমেলায় পরিণত হয়েছে।',
      hi: 'मानसून की एक शाम किताबों और कॉफ़ी से शुरू हुई यह दोस्ती आज दो परिवारों के सुंदर मिलन में बदल गई है।',
    },
    venueName: 'Rajbari Heritage Courtyard (Sample Venue)',
    venueAddress: 'North Kolkata Heritage Quarter, Kolkata, West Bengal 700005',
    venueCity: 'Kolkata, West Bengal',
    mapQuery: 'Kolkata, West Bengal, India',
    sampleShareSlug: 'arjun-ishita-sample',
    heroVisualUrl: REFERENCE_MEDIA.weddingPoster,
    palette: {
      bg: '#3B0C1A',
      surface: '#4E1122',
      accent: '#C9A24B',
      accentSoft: '#E7CA85',
      ink: '#FAF6EE',
      muted: '#E4D4BE',
      border: 'rgba(201, 162, 75, 0.42)',
    },
    schedule: [
      {
        id: 'ashirbaad',
        timeLabel: '10:30 AM IST',
        dateLabel: 'Sat, 20 Feb 2027',
        title: { en: 'Ashirbaad & Sangeet', bn: 'আশীর্বাদ ও সঙ্গীত', hi: 'आशीर्वाद एवं संगीत' },
        subtitle: {
          en: 'Family blessings, shehnai recital & festive lunch',
          bn: 'পরিবারের আশীর্বাদ, সানাই ও প্রীতিভোজ',
          hi: 'पारिवारिक आशीर्वाद, शहनाई और उत्सव भोज',
        },
        dressCode: { en: 'Ivory & Antique Gold', bn: 'আইভরি ও গোল্ড', hi: 'आइवरी और गोल्ड' },
        venue: 'Lotus Pavilion, Rajbari Heritage Courtyard',
      },
      {
        id: 'gayeholud',
        timeLabel: '09:00 AM IST',
        dateLabel: 'Sun, 21 Feb 2027',
        title: { en: 'Gaye Holud', bn: 'গায়ে হলুদ', hi: 'हल्दी समारोह' },
        subtitle: {
          en: 'Marigold garlands, turmeric ritual &folk melodies',
          bn: 'গাঁদা ফুলের সাজ ও মঙ্গল অনুষ্ঠান',
          hi: 'गेंदे के फूल और पारंपरिक हल्दी रस्म',
        },
        dressCode: { en: 'Marigold Yellow & Silk', bn: 'বাসন্তী ও সিল্ক', hi: 'पीला सिल्क' },
        venue: 'Sunlit Garden Lawn',
      },
      {
        id: 'bibaho',
        timeLabel: '06:30 PM IST',
        dateLabel: 'Sun, 21 Feb 2027',
        title: { en: 'Shubho Bibaho (Lagna)', bn: 'শুভ বিবাহ (লগ্ন)', hi: 'शुभ विवाह' },
        subtitle: {
          en: 'Shubho Drishti, Mala Bodol & Grand Heritage Feast',
          bn: 'শুভ দৃষ্টি, মালাবদল ও রাজকীয় ভোজ',
          hi: 'शुभ दृष्टि, वरमाला और शाही प्रीतिभोज',
        },
        dressCode: { en: 'Royal Maroon & Banarasi', bn: 'মেরুন ও বেনারসি', hi: 'रॉयल मैरून एवं बनारसी' },
        venue: 'Grand Mandap Hall, Rajbari Heritage Courtyard',
      },
    ],
    gallery: [
      {
        id: 'g1',
        caption: {
          en: 'Royal Bengal Heritage Mandap Atmosphere',
          bn: 'রয়্যাল বেঙ্গল ঐতিহ্যবাহী মণ্ডপ',
          hi: 'रॉयल बंगाल हेरिटेज मंडप',
        },
        imageUrl: REFERENCE_MEDIA.screen02Reveal,
        accent: '#C9A24B',
      },
      {
        id: 'g2',
        caption: {
          en: 'Golden Invitation Suite & Calligraphy',
          bn: 'সোনালি নিমন্ত্রণ ও ক্যালিগ্রাফি',
          hi: 'सुनहरा निमंत्रण और कैलीग्राफी',
        },
        imageUrl: REFERENCE_MEDIA.screen01Hero,
        accent: '#E7CA85',
      },
      {
        id: 'g3',
        caption: {
          en: 'Celebration Moments in Maroon & Gold',
          bn: 'মেরুন ও সোনালি রঙের উৎসব',
          hi: 'मैरून और गोल्ड में उत्सव के पल',
        },
        imageUrl: REFERENCE_MEDIA.weddingPoster,
        accent: '#C6A64F',
      },
    ],
  },

  birthday: {
    sampleId: 'sample-milestone-birthday',
    eventCategoryKey: 'birthday',
    templateId: 'celestial-birthday-bloom',
    supportedLanguages: ['en', 'bn', 'hi'],
    demoModeLabel: 'INTERACTIVE SAMPLE INVITATION',
    categoryTitle: {
      en: 'BIRTHDAYS',
      bn: 'জন্মদিন',
      hi: 'जन्मदिन',
    },
    worldHeadline: {
      en: 'MAKE EVERY YEAR MAGICAL.',
      bn: 'প্রতিটি জন্মদিন হোক জাদুকরী।',
      hi: 'हर साल को जादुई बनाएं।',
    },
    worldSupporting: {
      en: 'From little milestones to grand celebrations.',
      bn: 'ছোট্ট আনন্দ থেকে জমকালো উদযাপন—সবকিছুর জন্য নিখুঁত নিমন্ত্রণ।',
      hi: 'नन्हे पलों से लेकर भव्य जश्न तक के लिए खूबसूरत निमंत्रण।',
    },
    worldCtaLabel: 'CREATE BIRTHDAY INVITATION — FREE',
    coverKicker: {
      en: 'BIRTHDAY CELEBRATION',
      bn: 'শুভ জন্মদিন',
      hi: 'जन्मदिन उत्सव',
    },
    coverTitle: {
      en: 'An Evening of Joy & Wishes',
      bn: 'আনন্দ ও শুভেচ্ছার সন্ধ্যা',
      hi: 'खुशियों और शुभकामनाओं की शाम',
    },
    initials: 'A·1',
    hostNames: {
      en: 'Aarav Turns One',
      bn: 'আরভের প্রথম জন্মদিন',
      hi: 'आरव का पहला जन्मदिन',
    },
    eventDateDisplay: {
      en: 'Saturday, 18 April 2027',
      bn: 'শনিবার, ১৮ এপ্রিল ২০২৭',
      hi: 'शनिवार, 18 अप्रैल 2027',
    },
    startIsoUtc: '2027-04-18T12:30:00.000Z',
    endIsoUtc: '2027-04-18T16:30:00.000Z',
    timezone: 'Asia/Kolkata',
    welcomeMessage: {
      en: 'Join us for music, cake cutting, games, and warm memories as we celebrate Aarav’s very first milestone year.',
      bn: 'গান, কেক কাটা, আর ভালোবাসার আড্ডায় আরভের প্রথম জন্মদিন উদযাপনে আপনার উপস্থিতি আমাদের আনন্দিত করবে।',
      hi: 'संगीत, केक और ढेर सारी खुशियों के साथ आरव के पहले जन्मदिन का जश्न मनाने के लिए आपका स्वागत है।',
    },
    storyTitle: {
      en: 'Twelve Months of Wonder',
      bn: 'বারো মাসের মিষ্টি স্মৃতি',
      hi: 'बारह महीनों की प्यारी यादें',
    },
    storyBody: {
      en: 'From his very first smile to his first tiny footsteps, every day has filled our home with laughter.',
      bn: 'প্রথম হাসি থেকে প্রথম হাঁটা—প্রতিটি দিন আমাদের ঘর আনন্দে ভরিয়ে তুলেছে।',
      hi: 'पहली मुस्कान से पहले कदमों तक, हर दिन ने हमारे घर को खुशियों से भर दिया है।',
    },
    venueName: 'The Conservatory Lounge (Sample Venue)',
    venueAddress: 'Alipore Gardens, Kolkata, West Bengal 700027',
    venueCity: 'Kolkata, West Bengal',
    mapQuery: 'Alipore, Kolkata, West Bengal',
    sampleShareSlug: 'aarav-birthday-sample',
    heroVisualUrl: REFERENCE_MEDIA.birthdayPoster,
    palette: {
      bg: '#231624',
      surface: '#321E33',
      accent: '#E7CA85',
      accentSoft: '#F3C7D5',
      ink: '#FAF6EE',
      muted: '#E6D6E2',
      border: 'rgba(231, 202, 133, 0.4)',
    },
    schedule: [
      {
        id: 'b-welcome',
        timeLabel: '06:00 PM IST',
        dateLabel: 'Sat, 18 Apr 2027',
        title: { en: 'Welcome & Polaroid Corner', bn: 'স্বাগত ও ফটো কর্নার', hi: 'स्वागत एवं फोटो कॉर्नर' },
        subtitle: { en: 'Sparkling mocktails & acoustic harp', bn: 'মকটেল ও লাইভ মিউজিক', hi: 'मॉकटेल और लाइव संगीत' },
        dressCode: { en: 'Pastel & Champagne', bn: 'প্যাস্টেল ও শ্যাম্পেইন', hi: 'पेस्टल एवं शैम्पेन' },
        venue: 'Garden Atrium',
      },
      {
        id: 'b-cake',
        timeLabel: '07:30 PM IST',
        dateLabel: 'Sat, 18 Apr 2027',
        title: { en: 'Cake Cutting & Wishes', bn: 'কেক কাটা ও শুভেচ্ছা', hi: 'केक कटिंग और शुभकामनाएं' },
        subtitle: { en: 'Candlelight wish & dessert table', bn: 'কেক ও মিষ্টান্ন পরিবেশন', hi: 'केक और डेज़र्ट बार' },
        dressCode: { en: 'Festive Smart', bn: 'উৎসবের সাজ', hi: 'फेस्टिव स्मार्ट' },
        venue: 'Main Conservatory Hall',
      },
    ],
    gallery: [
      {
        id: 'bg1',
        caption: { en: 'Festive Champagne & Pastel Styling', bn: 'জন্মদিনের উৎসবমুখর সাজ', hi: 'उत्सव की सजावट' },
        imageUrl: REFERENCE_MEDIA.birthdayPoster,
        accent: '#F3C7D5',
      },
      {
        id: 'bg2',
        caption: { en: 'Celebration Universe Showcase', bn: 'সেলিব্রেশন গ্যালারি', hi: 'सेलिब्रेशन गैलरी' },
        imageUrl: REFERENCE_MEDIA.screen03Universe,
        accent: '#E7CA85',
      },
    ],
  },

  anniversary: {
    sampleId: 'sample-golden-anniversary',
    eventCategoryKey: 'anniversary',
    templateId: 'champagne-soiree-anniversary',
    supportedLanguages: ['en', 'bn', 'hi'],
    demoModeLabel: 'INTERACTIVE SAMPLE INVITATION',
    categoryTitle: {
      en: 'ANNIVERSARIES',
      bn: 'বিবাহবার্ষিকী',
      hi: 'वर्षगांठ',
    },
    worldHeadline: {
      en: 'CELEBRATE YOUR JOURNEY.',
      bn: 'উদযাপন করুন আপনার সুন্দর পথচলা।',
      hi: 'अपने खूबसूरत सफर का जश्न मनाएं।',
    },
    worldSupporting: {
      en: 'Every beautiful year deserves to be remembered.',
      bn: 'প্রতিটি ভালোবাসার বছর স্মরণীয় হয়ে থাকুক।',
      hi: 'प्यार का हर साल यादगार बनने के काबिल है।',
    },
    worldCtaLabel: 'CREATE ANNIVERSARY INVITATION — FREE',
    coverKicker: {
      en: '10 YEARS TOGETHER',
      bn: 'দশ বছরের পথচলা',
      hi: '10 वर्षों का साथ',
    },
    coverTitle: {
      en: 'A Candlelight Anniversary Soirée',
      bn: 'বিবাহবার্ষিকীর সান্ধ্য আসর',
      hi: 'कैंडललाइट वर्षगांठ समारोह',
    },
    initials: 'R & M',
    hostNames: {
      en: 'Rohan & Meera',
      bn: 'রোহন ও মীরা',
      hi: 'रोहन और मीरा',
    },
    eventDateDisplay: {
      en: 'Friday, 14 May 2027',
      bn: 'শুক্রবার, ১৪ মে ২০২৭',
      hi: 'शुक्रवार, 14 मई 2027',
    },
    startIsoUtc: '2027-05-14T14:00:00.000Z',
    endIsoUtc: '2027-05-14T17:30:00.000Z',
    timezone: 'Asia/Kolkata',
    welcomeMessage: {
      en: 'Ten years of laughter, resilience, and unforgettable memories—join us for a warm evening of candlelight, live piano, and dinner.',
      bn: 'হাসি, ভালোবাসা আর অসংখ্য স্মৃতির দশ বছর—মোমবাতির আলোয় আমাদের বিবাহবার্ষিকীর সন্ধ্যায় আপনাকে সাদর আমন্ত্রণ।',
      hi: 'मुस्कान, प्यार और यादों के दस साल—कैंडललाइट और संगीत की इस खास शाम में हमारे साथ शामिल हों।',
    },
    storyTitle: {
      en: 'A Decade in Bloom',
      bn: 'এক দশকের গল্প',
      hi: 'एक दशक की कहानी',
    },
    storyBody: {
      en: 'Every photograph on our wall holds a chapter we are grateful to have shared with the people we love most.',
      bn: 'আমাদের প্রতিটি ছবির গল্পে জড়িয়ে আছে প্রিয়জনদের ভালোবাসা ও আশীর্বাদ।',
      hi: 'हमारी हर तस्वीर में अपनों के प्यार और आशीर्वाद की अनमोल यादें बसी हैं।',
    },
    venueName: 'The Verandah Terrace (Sample Venue)',
    venueAddress: 'Park Street Quarter, Kolkata, West Bengal 700016',
    venueCity: 'Kolkata, West Bengal',
    mapQuery: 'Park Street, Kolkata, West Bengal',
    sampleShareSlug: 'rohan-meera-anniversary-sample',
    heroVisualUrl: REFERENCE_MEDIA.anniversaryPoster,
    palette: {
      bg: '#241217',
      surface: '#351A22',
      accent: '#E7CA85',
      accentSoft: '#F3D8D0',
      ink: '#FAF6EE',
      muted: '#E4D5CD',
      border: 'rgba(231, 202, 133, 0.4)',
    },
    schedule: [
      {
        id: 'a-toast',
        timeLabel: '07:30 PM IST',
        dateLabel: 'Fri, 14 May 2027',
        title: { en: 'Champagne Toast & Memory Wall', bn: 'শুভেচ্ছা ও স্মৃতির অ্যালবাম', hi: 'टोस्ट एवं मेमोरी वॉल' },
        subtitle: { en: 'Live grand piano & decade retrospective', bn: 'লাইভ পিয়ানো ও ছবির প্রদর্শনী', hi: 'लाइव पियानो और फोटो गैलरी' },
        dressCode: { en: 'Warm Ivory & Gold', bn: 'আইভরি ও সোনালি', hi: 'आइवरी एवं गोल्ड' },
        venue: 'Candlelight Terrace',
      },
      {
        id: 'a-dinner',
        timeLabel: '08:45 PM IST',
        dateLabel: 'Fri, 14 May 2027',
        title: { en: 'Tasting Dinner', bn: 'নৈশভোজ', hi: 'विशेष रात्रिभोज' },
        subtitle: { en: 'Curated five-course celebration menu', bn: 'বিশেষ সান্ধ্য ভোজ', hi: 'विशेष पाँच-कोर्स रात्रिभोज' },
        dressCode: { en: 'Evening Formal', bn: 'সান্ধ্য পোশাক', hi: 'इवनिंग फॉर्मल' },
        venue: 'Rosewood Dining Room',
      },
    ],
    gallery: [
      {
        id: 'ag1',
        caption: { en: 'Ivory & Champagne Gold Stationery', bn: 'আইভরি ও শ্যাম্পেইন সোনালি ডিজাইন', hi: 'आइवरी और शैम्पेन गोल्ड डिज़ाइन' },
        imageUrl: REFERENCE_MEDIA.anniversaryPoster,
        accent: '#E7CA85',
      },
      {
        id: 'ag2',
        caption: { en: 'Romantic Candlelight Evening', bn: 'মোমবাতির আলোর সন্ধ্যা', hi: 'कैंडललाइट शाम' },
        imageUrl: REFERENCE_MEDIA.screen02Reveal,
        accent: '#C6A64F',
      },
    ],
  },

  'corporate-event': {
    sampleId: 'sample-corporate-gala',
    eventCategoryKey: 'corporate-event',
    templateId: 'obsidian-executive-gala',
    supportedLanguages: ['en', 'bn', 'hi'],
    demoModeLabel: 'INTERACTIVE SAMPLE INVITATION',
    categoryTitle: {
      en: 'CORPORATE EVENTS',
      bn: 'কর্পোরেট ইভেন্ট',
      hi: 'कॉर्पोरेट इवेंट्स',
    },
    worldHeadline: {
      en: 'MAKE AN IMPRESSION.',
      bn: 'তৈরি করুন অনন্য পেশাদার ছাপ।',
      hi: 'बनाएं एक यादगार प्रभाव।',
    },
    worldSupporting: {
      en: 'Professional digital invitations for conferences, summits, product launches, and executive galas.',
      bn: 'সম্মেলন, প্রোডাক্ট লঞ্চ ও কর্পোরেট গালার জন্য আধুনিক ডিজিটাল আমন্ত্রণপত্র।',
      hi: 'कॉन्फ्रेंस, समिट, प्रोडक्ट लॉन्च और कॉर्पोरेट गाला के लिए प्रीमियम डिजिटल निमंत्रण।',
    },
    worldCtaLabel: 'CREATE CORPORATE INVITATION — FREE',
    coverKicker: {
      en: 'EXECUTIVE LEADERSHIP SUMMIT',
      bn: 'এক্সিকিউটিভ লিডারশিপ সামিট',
      hi: 'एग्जीक्यूटिव लीडरशिप समिट',
    },
    coverTitle: {
      en: 'Annual Innovation & Founders Gala',
      bn: 'বার্ষিক ইনোভেশন ও ফাউন্ডার্স গালা',
      hi: 'वार्षिक इनोवेशन एवं फाउंडर्स गाला',
    },
    initials: 'SL·27',
    hostNames: {
      en: 'Meridian Summit 2027',
      bn: 'মেরিডিয়ান সামিট ২০২৭',
      hi: 'मेरिडियन समिट 2027',
    },
    eventDateDisplay: {
      en: 'Thursday, 10 June 2027',
      bn: 'বৃহস্পতিবার, ১০ জুন ২০২৭',
      hi: 'गुरुवार, 10 जून 2027',
    },
    startIsoUtc: '2027-06-10T11:30:00.000Z',
    endIsoUtc: '2027-06-10T16:30:00.000Z',
    timezone: 'Asia/Kolkata',
    welcomeMessage: {
      en: 'You are cordially invited to our annual executive summit bringing together industry pioneers, keynote speakers, and partners for an evening of insight and connection.',
      bn: 'শীর্ষস্থানীয় উদ্যোক্তা ও বক্তাদের নিয়ে আয়োজিত আমাদের বার্ষিক সম্মেলনে আপনার উপস্থিতি একান্তভাবে কাম্য।',
      hi: 'उद्योग जगत के प्रमुख नेताओं और वक्ताओं के साथ हमारे वार्षिक एग्जीक्यूटिव समिट में आपका सादर स्वागत है।',
    },
    storyTitle: {
      en: 'Keynote Theme: Designing What Comes Next',
      bn: 'মূল আলোচনার বিষয়: আগামী দিনের উদ্ভাবন',
      hi: 'मुख्य विषय: भविष्य का निर्माण',
    },
    storyBody: {
      en: 'An intimate executive agenda featuring fireside conversations, live product showcases, and a black-tie awards dinner.',
      bn: 'মূল বক্তৃতা, প্রোডাক্ট প্রদর্শনী এবং সান্ধ্য পুরস্কার বিতরণী অনুষ্ঠান।',
      hi: 'मुख्य भाषण, लाइव प्रोडक्ट शोकेस और शाम का अवार्ड्स डिनर।',
    },
    venueName: 'Grand Ballroom, Bengal Convention Centre (Sample Venue)',
    venueAddress: 'New Town Business District, Kolkata, West Bengal 700156',
    venueCity: 'Kolkata, West Bengal',
    mapQuery: 'New Town, Kolkata, West Bengal',
    sampleShareSlug: 'meridian-summit-sample',
    heroVisualUrl: REFERENCE_MEDIA.corporatePoster,
    palette: {
      bg: '#08090F',
      surface: '#111320',
      accent: '#C6A64F',
      accentSoft: '#E7CA85',
      ink: '#FAF6EE',
      muted: '#B8C0D0',
      border: 'rgba(198, 166, 79, 0.36)',
    },
    schedule: [
      {
        id: 'c-keynote',
        timeLabel: '05:00 PM IST',
        dateLabel: 'Thu, 10 Jun 2027',
        title: { en: 'Opening Keynote & Showcase', bn: 'উদ্বোধনী মূল ভাষণ', hi: 'उद्घाटन मुख्य भाषण' },
        subtitle: { en: 'Executive addresses & live demonstrations', bn: 'বিশেষজ্ঞ বক্তৃতা ও প্রদর্শনী', hi: 'नेतृत्व संबोधन और लाइव डेमो' },
        dressCode: { en: 'Executive Black Tie', bn: 'ফর্মাল স্যুট', hi: 'एग्जीक्यूटिव फॉर्मल' },
        venue: 'Main Auditorium Stage',
      },
      {
        id: 'c-gala',
        timeLabel: '07:45 PM IST',
        dateLabel: 'Thu, 10 Jun 2027',
        title: { en: 'Awards Gala & Networking', bn: 'পুরস্কার বিতরণী ও নেটওয়ার্কিং', hi: 'अवार्ड्स गाला एवं नेटवर्किंग' },
        subtitle: { en: 'Annual honors & hosted banquet', bn: 'সম্মাননা ও নৈশভোজ', hi: 'वार्षिक सम्मान और रात्रिभोज' },
        dressCode: { en: 'Formal Evening', bn: 'সান্ধ্য ফর্মাল', hi: 'फॉर्मल इवनिंग' },
        venue: 'Obsidian Ballroom',
      },
    ],
    gallery: [
      {
        id: 'cg1',
        caption: { en: 'Executive Black & Metallic Gold Identity', bn: 'এক্সিকিউটিভ ব্ল্যাক ও গোল্ড ডিজাইন', hi: 'एग्जीक्यूटिव ब्लैक और गोल्ड डिज़ाइन' },
        imageUrl: REFERENCE_MEDIA.corporatePoster,
        accent: '#C6A64F',
      },
      {
        id: 'cg2',
        caption: { en: 'Stage & Invitation System', bn: 'কনফারেন্স ও আমন্ত্রণপত্র', hi: 'कॉन्फ्रेंस एवं निमंत्रण' },
        imageUrl: REFERENCE_MEDIA.screen03Universe,
        accent: '#E7CA85',
      },
    ],
  },

  engagement: {
    sampleId: 'sample-royal-engagement',
    eventCategoryKey: 'engagement',
    templateId: 'ivory-ring-ceremony',
    supportedLanguages: ['en', 'bn', 'hi'],
    demoModeLabel: 'INTERACTIVE SAMPLE INVITATION',
    categoryTitle: {
      en: 'ENGAGEMENTS',
      bn: 'আংটি বদল',
      hi: 'सगाई समारोह',
    },
    worldHeadline: {
      en: 'THE PROMISE OF FOREVER.',
      bn: 'চিরদিনের প্রতিশ্রুতি।',
      hi: 'हमेशा के साथ का वादा।',
    },
    worldSupporting: {
      en: 'Announce your engagement with luminous elegance and effortless guest RSVP.',
      bn: 'আপনার আংটি বদলের শুভ সংবাদ প্রিয়জনদের কাছে পৌঁছে দিন আভিজাত্যের সাথে।',
      hi: 'अपनी सगाई की खुशखबरी को शाही अंदाज में अपनों तक पहुँचाएं।',
    },
    worldCtaLabel: 'CREATE ENGAGEMENT INVITATION — FREE',
    coverKicker: {
      en: 'RING CEREMONY',
      bn: 'আংটি বদল অনুষ্ঠান',
      hi: 'सगाई समारोह',
    },
    coverTitle: {
      en: 'The Engagement Celebration',
      bn: 'শুভ বাগদানের আমন্ত্রণ',
      hi: 'सगाई का शुभ उत्सव',
    },
    initials: 'K & D',
    hostNames: {
      en: 'Kabir & Diya',
      bn: 'কবীর ও দিয়া',
      hi: 'कबीर और दीया',
    },
    eventDateDisplay: {
      en: 'Sunday, 14 March 2027',
      bn: 'রবিবার, ১৪ মার্চ ২০২৭',
      hi: 'रविवार, 14 मार्च 2027',
    },
    startIsoUtc: '2027-03-14T13:30:00.000Z',
    endIsoUtc: '2027-03-14T17:30:00.000Z',
    timezone: 'Asia/Kolkata',
    welcomeMessage: {
      en: 'Two hearts, one promise. Join our families as Kabir & Diya exchange rings and begin their journey together.',
      bn: 'দুটি মনের এক প্রতিশ্রুতি—কবীর ও দিয়ার আংটি বদলের অনুষ্ঠানে আপনাকে সাদর আমন্ত্রণ।',
      hi: 'दो दिल, एक वादा—कबीर और दीया की सगाई के शुभ अवसर पर आपका हार्दिक स्वागत है।',
    },
    storyTitle: {
      en: 'She Said Yes',
      bn: 'সুন্দর সূচনা',
      hi: 'एक प्यारी शुरुआत',
    },
    storyBody: {
      en: 'Surrounded by twilight lanterns and our closest friends, we decided to turn our favorite chapter into a lifetime.',
      bn: 'সন্ধ্যার আলো আর প্রিয়জনদের মাঝে শুরু হলো আমাদের নতুন অধ্যায়।',
      hi: 'अपनों के बीच शुरू हुआ हमारे जीवन का सबसे खूबसूरत अध्याय।',
    },
    venueName: 'The Glass Pavilion (Sample Venue)',
    venueAddress: 'Ballygunge Circular Road, Kolkata 700019',
    venueCity: 'Kolkata, West Bengal',
    mapQuery: 'Ballygunge, Kolkata, West Bengal',
    sampleShareSlug: 'kabir-diya-engagement-sample',
    heroVisualUrl: REFERENCE_MEDIA.weddingPoster,
    palette: {
      bg: '#2A1420',
      surface: '#3B1C2D',
      accent: '#E7CA85',
      accentSoft: '#F3D2C1',
      ink: '#FAF6EE',
      muted: '#E5D5CE',
      border: 'rgba(231, 202, 133, 0.42)',
    },
    schedule: [
      {
        id: 'e-ring',
        timeLabel: '07:00 PM IST',
        dateLabel: 'Sun, 14 Mar 2027',
        title: { en: 'Ring Exchange & Sangeet', bn: 'আংটি বদল ও সঙ্গীত', hi: 'अंगूठी रस्म और संगीत' },
        subtitle: { en: 'Ceremonial exchange followed by dinner', bn: 'আংটি বদল ও নৈশভোজ', hi: 'सगाई रस्म और रात्रिभोज' },
        dressCode: { en: 'Rose Gold & Emerald', bn: 'রোজ গোল্ড ও এমারেল্ড', hi: 'रोज़ गोल्ड और एमरल्ड' },
        venue: 'The Glass Pavilion',
      },
    ],
    gallery: [
      {
        id: 'eg1',
        caption: { en: 'Twilight Ring Ceremony Styling', bn: 'সন্ধ্যার আংটি বদল অনুষ্ঠান', hi: 'सगाई की शाम' },
        imageUrl: REFERENCE_MEDIA.screen01Hero,
        accent: '#E7CA85',
      },
    ],
  },

  'baby-shower': {
    sampleId: 'sample-floral-baby-shower',
    eventCategoryKey: 'baby-shower',
    templateId: 'blossom-saadh-shower',
    supportedLanguages: ['en', 'bn', 'hi'],
    demoModeLabel: 'INTERACTIVE SAMPLE INVITATION',
    categoryTitle: {
      en: 'BABY SHOWER',
      bn: 'সাধ অনুষ্ঠান',
      hi: 'गोद भराई',
    },
    worldHeadline: {
      en: 'WELCOMING LITTLE JOY.',
      bn: 'নতুন অতিথির আগমনী।',
      hi: 'नन्हीं खुशियों का स्वागत।',
    },
    worldSupporting: {
      en: 'Warm floral invitations for baby showers, Saadh, and naming ceremonies.',
      bn: 'সাধ ও নামকরণ অনুষ্ঠানের জন্য স্নিগ্ধ ও সুন্দর ডিজিটাল নিমন্ত্রণ।',
      hi: 'गोद भराई और नामकरण के लिए सुंदर पुष्प निमंत्रण।',
    },
    worldCtaLabel: 'CREATE BABY SHOWER INVITATION — FREE',
    coverKicker: {
      en: 'SHUBHO SAADH · BABY SHOWER',
      bn: 'শুভ সাধ অনুষ্ঠান',
      hi: 'शुभ गोद भराई',
    },
    coverTitle: {
      en: 'Blessings for the Little One',
      bn: 'নতুন অতিথির জন্য আশীর্বাদ',
      hi: 'नन्हे मेहमान के लिए आशीर्वाद',
    },
    initials: 'A & S',
    hostNames: {
      en: 'Ananya & Siddharth',
      bn: 'অনন্যা ও সিদ্ধার্থ',
      hi: 'अनन्या और सिद्धार्थ',
    },
    eventDateDisplay: {
      en: 'Sunday, 25 April 2027',
      bn: 'রবিবার, ২৫ এপ্রিল ২০২৭',
      hi: 'रविवार, 25 अप्रैल 2027',
    },
    startIsoUtc: '2027-04-25T06:30:00.000Z',
    endIsoUtc: '2027-04-25T10:30:00.000Z',
    timezone: 'Asia/Kolkata',
    welcomeMessage: {
      en: 'A tiny miracle is on the way. Join us for warm blessings, traditional delicacies, and cheerful afternoon celebrations.',
      bn: 'আমাদের পরিবারে নতুন অতিথির আগমনের আগে আশীর্বাদ ও প্রীতিভোজে আপনার সাদর আমন্ত্রণ।',
      hi: 'हमारे परिवार में नन्हे मेहमान के आगमन से पहले आशीर्वाद और उत्सव में आपका स्वागत है।',
    },
    storyTitle: {
      en: 'Counting Down to Tiny Toes',
      bn: 'অপেক্ষার মিষ্টি প্রহর',
      hi: 'नन्हे कदमों का इंतज़ार',
    },
    storyBody: {
      en: 'Filled with gratitude and excitement as we prepare to welcome our little bundle of joy this summer.',
      bn: 'আনন্দ আর কৃতজ্ঞতায় ভরা মন নিয়ে নতুন অতিথির অপেক্ষায় আছি।',
      hi: 'अपार खुशी और कृतज्ञता के साथ हम अपने नन्हे मेहमान का इंतज़ार कर रहे हैं।',
    },
    venueName: 'Blossom Courtyard (Sample Venue)',
    venueAddress: 'Salt Lake Sector I, Kolkata 700064',
    venueCity: 'Kolkata, West Bengal',
    mapQuery: 'Salt Lake, Kolkata, West Bengal',
    sampleShareSlug: 'ananya-saadh-sample',
    heroVisualUrl: REFERENCE_MEDIA.birthdayPoster,
    palette: {
      bg: '#231A20',
      surface: '#33242D',
      accent: '#E7CA85',
      accentSoft: '#F4CFD8',
      ink: '#FAF6EE',
      muted: '#E6D6DE',
      border: 'rgba(231, 202, 133, 0.38)',
    },
    schedule: [
      {
        id: 'bs-bless',
        timeLabel: '12:00 PM IST',
        dateLabel: 'Sun, 25 Apr 2027',
        title: { en: 'Saadh Blessings & Lunch', bn: 'সাধ ও মধ্যাহ্নভোজ', hi: 'गोद भराई व प्रीतिभोज' },
        subtitle: { en: 'Traditional Bengali feast & family games', bn: 'ঐতিহ্যবাহী ভোজ ও আড্ডা', hi: 'पारंपरिक भोज एवं परिवार संग उत्सव' },
        dressCode: { en: 'Soft Floral & Ivory', bn: 'হালকা ফুলের সাজ', hi: 'हल्का फ्लोरल व आइवरी' },
        venue: 'Blossom Courtyard',
      },
    ],
    gallery: [
      {
        id: 'bsg1',
        caption: { en: 'Warm Floral Celebration Theme', bn: 'স্নিগ্ধ ফুলের সাজ', hi: 'पुष्प उत्सव थीम' },
        imageUrl: REFERENCE_MEDIA.birthdayPoster,
        accent: '#F4CFD8',
      },
    ],
  },
};

export function resolveSampleForCategory(categoryKey: string): CinematicSampleInvitation {
  const normalized = categoryKey.toLowerCase();
  if (CINEMATIC_SAMPLES[normalized]) return CINEMATIC_SAMPLES[normalized];
  if (normalized.includes('corp') || normalized.includes('conf') || normalized.includes('launch')) {
    return { ...CINEMATIC_SAMPLES['corporate-event'], isFallbackSample: true };
  }
  if (normalized.includes('birth') || normalized.includes('party') || normalized.includes('grad') || normalized.includes('school')) {
    return { ...CINEMATIC_SAMPLES.birthday, isFallbackSample: true };
  }
  if (normalized.includes('anniv') || normalized.includes('reunion')) {
    return { ...CINEMATIC_SAMPLES.anniversary, isFallbackSample: true };
  }
  if (normalized.includes('baby') || normalized.includes('rice') || normalized.includes('house')) {
    return { ...CINEMATIC_SAMPLES['baby-shower'], isFallbackSample: true };
  }
  if (normalized.includes('engage') || normalized.includes('recep')) {
    return { ...CINEMATIC_SAMPLES.engagement, isFallbackSample: true };
  }
  return { ...CINEMATIC_SAMPLES.wedding, isFallbackSample: true };
}

export const MULTILINGUAL_MARKETING = {
  screen03Headline: {
    en: ['Every Event.', 'Every Emotion.'],
    bn: ['প্রতিটি অনুষ্ঠান।', 'প্রতিটি অনুভূতি।'],
    hi: ['हर आयोजन।', 'हर एहसास।'],
  },
  screen03Subhead: {
    en: 'One Platform. 100% FREE.',
    bn: 'একটাই প্ল্যাটফর্ম। সম্পূর্ণ বিনামূল্যে।',
    hi: 'एक प्लेटफॉर्म। बिल्कुल मुफ्त।',
  },
  screen03Supporting: {
    en: 'Whatever you celebrate, make the beginning unforgettable.',
    bn: 'অনুষ্ঠান যাই হোক না কেন, শুরুটা হোক অবিস্মরণীয়।',
    hi: 'उत्सव कोई भी हो, शुरुआत को अविस्मरणीय बनाएं।',
  },
  screen05Headline: {
    en: ['Your Dream Invitation.', 'Three Simple Stages.'],
    bn: ['আপনার স্বপ্নের নিমন্ত্রণ।', 'মাত্র তিনটি সহজ ধাপে।'],
    hi: ['आपके सपनों का निमंत्रण।', 'सिर्फ तीन आसान चरणों में।'],
  },
  screen05Stages: {
    en: ['Sign Up Free', 'Personalize', 'Publish & Share'],
    bn: ['ফ্রি অ্যাকাউন্ট তৈরি করুন', 'নিজের মতো সাজান', 'প্রকাশ করুন ও শেয়ার করুন'],
    hi: ['मुफ्त अकाउंट बनाएं', 'अपने अनुसार सजाएं', 'प्रकाशित करें और शेयर करें'],
  },
} as const;

/**
 * Safely parses and allowlist-validates campaign attribution query parameters.
 * Never injects unvalidated URL strings into DOM.
 */
const SAFE_PARAM_RE = /^[a-zA-Z0-9_-]{1,48}$/;
const ALLOWED_EVENT_KEYS = new Set([
  'wedding',
  'birthday',
  'anniversary',
  'corporate-event',
  'corporate',
  'engagement',
  'baby-shower',
]);

export function parseValidatedCampaignParams(): CampaignAttribution {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  const clean = (key: string): string | undefined => {
    const val = params.get(key)?.trim();
    if (!val || !SAFE_PARAM_RE.test(val)) return undefined;
    return val;
  };

  const utmSource = clean('utm_source');
  const utmMedium = clean('utm_medium');
  const utmCampaign = clean('utm_campaign');
  const utmContent = clean('utm_content');

  const rawEvent = (params.get('event') || params.get('category') || '').trim().toLowerCase();
  let preferredEventKey: string | undefined;
  if (ALLOWED_EVENT_KEYS.has(rawEvent)) {
    preferredEventKey = rawEvent === 'corporate' ? 'corporate-event' : rawEvent;
  } else if (utmCampaign) {
    const lowerCamp = utmCampaign.toLowerCase();
    if (lowerCamp.includes('wedding') || lowerCamp.includes('biye')) preferredEventKey = 'wedding';
    else if (lowerCamp.includes('birthday')) preferredEventKey = 'birthday';
    else if (lowerCamp.includes('anniversary')) preferredEventKey = 'anniversary';
    else if (lowerCamp.includes('corporate') || lowerCamp.includes('gala')) preferredEventKey = 'corporate-event';
  }

  const rawLang = (params.get('lang') || '').trim().toLowerCase();
  let preferredLocale: CinematicLocale | undefined;
  if (rawLang === 'bn' || rawLang === 'bengali') preferredLocale = 'bn';
  else if (rawLang === 'hi' || rawLang === 'hindi') preferredLocale = 'hi';
  else if (rawLang === 'en') preferredLocale = 'en';
  else if (utmCampaign && /bengali|kolkata|bangla|bn/i.test(utmCampaign)) preferredLocale = 'bn';

  return {
    utmSource,
    utmMedium,
    utmCampaign,
    utmContent,
    preferredEventKey,
    preferredLocale,
  };
}

/**
 * Consent-aware, deduplicated client-side marketing analytics helper.
 * Never transmits private user/guest PII.
 */
const FIRED_ONCE_EVENTS = new Set<string>();

export function trackCinematicEvent(
  eventName: string,
  payload?: {
    category?: string;
    templateId?: string;
    locale?: CinematicLocale;
    stage?: string;
    dedupeKey?: string;
    attribution?: CampaignAttribution;
  },
): void {
  if (typeof window === 'undefined') return;
  if (payload?.dedupeKey) {
    if (FIRED_ONCE_EVENTS.has(payload.dedupeKey)) return;
    FIRED_ONCE_EVENTS.add(payload.dedupeKey);
  }

  const safePayload = sanitizePayload({
    category: payload?.category,
    template_id: payload?.templateId,
    locale: payload?.locale,
    stage: payload?.stage,
    utm_source: payload?.attribution?.utmSource,
    utm_campaign: payload?.attribution?.utmCampaign,
  });

  try {
    if (eventName === 'invitation_preview_opened') {
      trackInvitationPreview({
        preview_type: 'sample_modal',
        event_category: payload?.category,
        theme_key: payload?.templateId,
        locale: payload?.locale,
      });
    } else if (eventName === 'world_explored' || eventName === 'category_selected') {
      trackViewContent({
        content_name: payload?.category ? `Celebration World: ${payload.category}` : 'Celebration World',
        content_category: payload?.category || 'celebration_world',
        content_type: 'landing_section',
      });
    } else if (hasAnalyticsConsent()) {
      pushToDataLayer(eventName, safePayload);
    }

    const w = window as unknown as {
      __STARVNT_ANALYTICS__?: Array<Record<string, unknown>>;
    };
    if (!Array.isArray(w.__STARVNT_ANALYTICS__)) {
      w.__STARVNT_ANALYTICS__ = [];
    }
    w.__STARVNT_ANALYTICS__.push({ event: eventName, ...safePayload, ts: Date.now() });
  } catch {
    // Analytics must never interrupt UX
  }
}
