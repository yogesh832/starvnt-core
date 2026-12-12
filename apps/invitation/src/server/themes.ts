export interface ThemePalette {
  bg: string;
  bgOuter: string;
  surface: string;
  surfaceAlt: string;
  ink: string;
  inkMuted: string;
  accent: string;
  accentInk: string;
  gold: string;
  border: string;
}

export interface BengaliThemeSeed {
  key: string;
  nameBn: string;
  nameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  motifStyle: string;
  sortOrder: number;
  palette: ThemePalette;
}

export const BENGALI_WEDDING_THEMES: BengaliThemeSeed[] = [
  {
    key: 'royal-bengal',
    nameBn: 'রয়্যাল বেঙ্গল',
    nameEn: 'Royal Bengal',
    descriptionBn: 'উষ্ণ আইভরি, সিঁদুর মেরুন ও প্রাচীন সোনালি আলপনার রাজকীয় ঐতিহ্য।',
    descriptionEn: 'Warm ivory parchment, deep sindoor maroon, and antique gold alpana framing.',
    motifStyle: 'alpana-royal',
    sortOrder: 0,
    palette: {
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
    },
  },
  {
    key: 'zamindar-bari',
    nameBn: 'জমিদার বাড়ির বিবাহ',
    nameEn: 'Zamindar Bari Heritage',
    descriptionBn: 'পুরোনো কলকাতার ঠাকুরদালান, খিলান, প্রদীপ ও গাঁদা ফুলের আভিজাত্য।',
    descriptionEn: 'Old Calcutta thakurdalan arches, brass pradip lamps, and marigold courtyard elegance.',
    motifStyle: 'mandap-pradip',
    sortOrder: 1,
    palette: {
      bg: '#F7EFE2',
      bgOuter: '#E5D6BE',
      surface: '#FCF8F0',
      surfaceAlt: '#EFE3CE',
      ink: '#2D1A12',
      inkMuted: '#6D5244',
      accent: '#6E1E1A',
      accentInk: '#FCF8F0',
      gold: '#B88936',
      border: 'rgba(184, 137, 54, 0.46)',
    },
  },
  {
    key: 'shankha-sindoor',
    nameBn: 'শঙ্খ ও সিঁদুর',
    nameEn: 'Shankha & Sindoor',
    descriptionBn: 'শুভ্র শাঁখা, উজ্জ্বল সিঁদুর লাল ও সোনালি পদ্মফুলের মঙ্গলময় রূপ।',
    descriptionEn: 'Pure conch ivory, sacred sindoor crimson, and golden lotus benedictions.',
    motifStyle: 'shankha-lotus',
    sortOrder: 2,
    palette: {
      bg: '#FDF9F5',
      bgOuter: '#F2E7DF',
      surface: '#FFFFFF',
      surfaceAlt: '#FAEEE9',
      ink: '#2D1014',
      inkMuted: '#734A50',
      accent: '#9E1B24',
      accentInk: '#FFFFFF',
      gold: '#C89B3C',
      border: 'rgba(158, 27, 36, 0.24)',
    },
  },
  {
    key: 'traditional-alpana',
    nameBn: 'ঐতিহ্যবাহী আলপনা',
    nameEn: 'Traditional Alpana',
    descriptionBn: 'বাংলার লোকশিল্প, চালের গুঁড়োর আলপনা ও শোলার সূক্ষ্ম কারুকাজ।',
    descriptionEn: 'Folk rice-paste alpana geometry paired with intricate shola craft medallions.',
    motifStyle: 'shola-alpana',
    sortOrder: 3,
    palette: {
      bg: '#FAF5EB',
      bgOuter: '#E9DFCE',
      surface: '#FFFDF7',
      surfaceAlt: '#F2E8D5',
      ink: '#2B1813',
      inkMuted: '#6E554B',
      accent: '#82281F',
      accentInk: '#FFFDF7',
      gold: '#C4913B',
      border: 'rgba(130, 40, 31, 0.28)',
    },
  },
  {
    key: 'maroon-antique-gold',
    nameBn: 'মেরুন ও অ্যান্টিক গোল্ড',
    nameEn: 'Maroon & Antique Gold',
    descriptionBn: 'গভীর মেরুন মখমল আবহ ও সোনালি জরির অভিজাত সান্ধ্য নকশা।',
    descriptionEn: 'Deep velvet maroon canvas illuminated with luminous antique gold zari linework.',
    motifStyle: 'topor-zari',
    sortOrder: 4,
    palette: {
      bg: '#2A0A14',
      bgOuter: '#1A050C',
      surface: '#380E1B',
      surfaceAlt: '#461323',
      ink: '#FAF3E3',
      inkMuted: '#D6BEA0',
      accent: '#C9A24B',
      accentInk: '#240811',
      gold: '#DFBA66',
      border: 'rgba(201, 162, 75, 0.36)',
    },
  },
  {
    key: 'rajokiyo-banarasi',
    nameBn: 'রাজকীয় বেনারসি',
    nameEn: 'Rajokiyo Banarasi',
    descriptionBn: 'লাল-মেরুন বেনারসির পাড়, পদ্ম-কলকা ও সোনালি জরির ঐতিহ্য।',
    descriptionEn: 'Rich Banarasi brocade tones with woven gold lotus-kalka borders and regal contrast.',
    motifStyle: 'banarasi-lotus',
    sortOrder: 5,
    palette: {
      bg: '#FAF3EC',
      bgOuter: '#EAD8CB',
      surface: '#FFFBF7',
      surfaceAlt: '#F5E5DA',
      ink: '#310C15',
      inkMuted: '#724650',
      accent: '#630E24',
      accentInk: '#FFFBF7',
      gold: '#D1A03E',
      border: 'rgba(209, 160, 62, 0.45)',
    },
  },
  {
    key: 'shantiniketan-touch',
    nameBn: 'শান্তিনিকেতনের ছোঁয়া',
    nameEn: 'Shantiniketan Touch',
    descriptionBn: 'রাঙামাটি, কাঁচা হলুদ, শান্ত আলপনা ও রাবীন্দ্রিক স্নিগ্ধতা।',
    descriptionEn: 'Earthy terracotta, raw turmeric marigold, hand-drawn alpana, and lyrical serenity.',
    motifStyle: 'marigold-alpana',
    sortOrder: 6,
    palette: {
      bg: '#FBF7EE',
      bgOuter: '#EDE5D4',
      surface: '#FFFDF9',
      surfaceAlt: '#F5ECDA',
      ink: '#2D2118',
      inkMuted: '#6D5B4C',
      accent: '#9A4326',
      accentInk: '#FFFDF9',
      gold: '#C99635',
      border: 'rgba(154, 67, 38, 0.28)',
    },
  },
  {
    key: 'minimal-luxury-bengal',
    nameBn: 'মিনিমাল লাক্সারি বেঙ্গল',
    nameEn: 'Minimal Luxury Bengal',
    descriptionBn: 'পরিমিত আলপনা রেখা, প্রশস্ত সাদা পরিসর ও আধুনিক বাঙালি আভিজাত্য।',
    descriptionEn: 'Restrained hairline alpana accents, serene warm alabaster, and modern Bengali elegance.',
    motifStyle: 'minimal-shankha',
    sortOrder: 7,
    palette: {
      bg: '#FAF8F4',
      bgOuter: '#ECE8E0',
      surface: '#FFFFFF',
      surfaceAlt: '#F3EFE8',
      ink: '#1E1A18',
      inkMuted: '#625A54',
      accent: '#4E1122',
      accentInk: '#FFFFFF',
      gold: '#B59450',
      border: 'rgba(30, 26, 24, 0.14)',
    },
  },
];

export const BENGALI_CEREMONY_PRESETS = [
  { ceremonyType: 'ASHIRBAD', titleBn: 'আশীর্বাদ', titleEn: 'Ashirbad' },
  { ceremonyType: 'AIBURO_BHAT', titleBn: 'আইবুড়ো ভাত', titleEn: 'Aiburo Bhat' },
  { ceremonyType: 'MEHENDI', titleBn: 'মেহেন্দি', titleEn: 'Mehendi' },
  { ceremonyType: 'GAYE_HOLUD', titleBn: 'গায়ে হলুদ', titleEn: 'Gaye Holud' },
  { ceremonyType: 'SHUBHO_BIBAHO', titleBn: 'শুভ বিবাহ', titleEn: 'Shubho Bibaho' },
  { ceremonyType: 'BOUBHAT', titleBn: 'বৌভাত', titleEn: 'Boubhat' },
  { ceremonyType: 'RECEPTION', titleBn: 'বিবাহোত্তর সংবর্ধনা', titleEn: 'Wedding Reception' },
];
