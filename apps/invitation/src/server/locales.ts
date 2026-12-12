export interface LocaleDefinition {
  code: string;
  nameEn: string;
  nativeName: string;
  region: 'INDIAN' | 'INTERNATIONAL';
  dir: 'ltr' | 'rtl';
  bcp47: string;
}

export const SUPPORTED_LOCALES: LocaleDefinition[] = [
  // Indian Languages
  { code: 'en', nameEn: 'English', nativeName: 'English', region: 'INDIAN', dir: 'ltr', bcp47: 'en-IN' },
  { code: 'bn', nameEn: 'Bengali', nativeName: 'বাংলা', region: 'INDIAN', dir: 'ltr', bcp47: 'bn-IN' },
  { code: 'hi', nameEn: 'Hindi', nativeName: 'हिन्दी', region: 'INDIAN', dir: 'ltr', bcp47: 'hi-IN' },
  { code: 'as', nameEn: 'Assamese', nativeName: 'অসমীয়া', region: 'INDIAN', dir: 'ltr', bcp47: 'as-IN' },
  { code: 'or', nameEn: 'Odia', nativeName: 'ଓଡ଼ିଆ', region: 'INDIAN', dir: 'ltr', bcp47: 'or-IN' },
  { code: 'mr', nameEn: 'Marathi', nativeName: 'मराठी', region: 'INDIAN', dir: 'ltr', bcp47: 'mr-IN' },
  { code: 'gu', nameEn: 'Gujarati', nativeName: 'ગુજરાતી', region: 'INDIAN', dir: 'ltr', bcp47: 'gu-IN' },
  { code: 'pa', nameEn: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', region: 'INDIAN', dir: 'ltr', bcp47: 'pa-IN' },
  { code: 'ta', nameEn: 'Tamil', nativeName: 'தமிழ்', region: 'INDIAN', dir: 'ltr', bcp47: 'ta-IN' },
  { code: 'te', nameEn: 'Telugu', nativeName: 'తెలుగు', region: 'INDIAN', dir: 'ltr', bcp47: 'te-IN' },
  { code: 'kn', nameEn: 'Kannada', nativeName: 'ಕನ್ನಡ', region: 'INDIAN', dir: 'ltr', bcp47: 'kn-IN' },
  { code: 'ml', nameEn: 'Malayalam', nativeName: 'മലയാളം', region: 'INDIAN', dir: 'ltr', bcp47: 'ml-IN' },
  { code: 'ur', nameEn: 'Urdu', nativeName: 'اردو', region: 'INDIAN', dir: 'rtl', bcp47: 'ur-IN' },
  { code: 'ne', nameEn: 'Nepali', nativeName: 'नेपाली', region: 'INDIAN', dir: 'ltr', bcp47: 'ne-NP' },

  // International Languages
  { code: 'ar', nameEn: 'Arabic', nativeName: 'العربية', region: 'INTERNATIONAL', dir: 'rtl', bcp47: 'ar-AE' },
  { code: 'fr', nameEn: 'French', nativeName: 'Français', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'fr-FR' },
  { code: 'es', nameEn: 'Spanish', nativeName: 'Español', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'es-ES' },
  { code: 'de', nameEn: 'German', nativeName: 'Deutsch', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'de-DE' },
  { code: 'pt', nameEn: 'Portuguese', nativeName: 'Português', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'pt-BR' },
  { code: 'it', nameEn: 'Italian', nativeName: 'Italiano', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'it-IT' },
  { code: 'ru', nameEn: 'Russian', nativeName: 'Русский', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'ru-RU' },
  { code: 'ja', nameEn: 'Japanese', nativeName: '日本語', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'ja-JP' },
  { code: 'ko', nameEn: 'Korean', nativeName: '한국어', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'ko-KR' },
  { code: 'zh-CN', nameEn: 'Simplified Chinese', nativeName: '简体中文', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'zh-CN' },
  { code: 'zh-TW', nameEn: 'Traditional Chinese', nativeName: '繁體中文', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'zh-TW' },
  { code: 'id', nameEn: 'Indonesian', nativeName: 'Bahasa Indonesia', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'id-ID' },
  { code: 'th', nameEn: 'Thai', nativeName: 'ไทย', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'th-TH' },
  { code: 'tr', nameEn: 'Turkish', nativeName: 'Türkçe', region: 'INTERNATIONAL', dir: 'ltr', bcp47: 'tr-TR' },
];

export const TRANSLATION_MODES = [
  { key: 'ACCURATE', label: 'Accurate Translation', desc: 'Faithful meaning preservation with clean grammar.' },
  { key: 'NATIVE', label: 'Natural Native Adaptation', desc: 'Idiomatic phrasing that reads naturally to native speakers.' },
  { key: 'CREATIVE', label: 'Premium Creative Adaptation', desc: 'Elevated ceremonial or brand hospitality tone.' },
  { key: 'BILINGUAL', label: 'Bilingual Presentation', desc: 'Pairs native translation with English subtitles.' },
] as const;

export const WRITING_TONES = [
  'Royal',
  'Luxury',
  'Romantic',
  'Emotional',
  'Traditional',
  'Professional',
  'Formal',
  'Friendly',
  'Festive',
  'Minimal',
  'Youthful',
  'Spiritual',
] as const;

export function getLocaleDef(code: string): LocaleDefinition {
  return SUPPORTED_LOCALES.find((l) => l.code.toLowerCase() === code.toLowerCase()) || SUPPORTED_LOCALES[0];
}

export interface GuestUiStrings {
  saveCalendar: string;
  directions: string;
  shareWhatsApp: string;
  scheduleTitle: string;
  participantsTitle: string;
  venueTitle: string;
  galleryTitle: string;
  rsvpTitle: string;
  guestbookTitle: string;
  conciergeTitle: string;
  conciergePlaceholder: string;
  conciergeAsk: string;
  submitRsvp: string;
  fullName: string;
  attending: string;
  maybe: string;
  declined: string;
  guestsCount: string;
  company: string;
  designation: string;
  email: string;
  dietary: string;
  message: string;
  sendWish: string;
  days: string;
  hours: string;
  mins: string;
  secs: string;
  rsvpSuccess: string;
  wishSuccess: string;
  poweredBy: string;
  seatsLeft: string;
  capacityFull: string;
  guestPassTitle: string;
}

const EN_UI: GuestUiStrings = {
  saveCalendar: 'Save to Calendar',
  directions: 'Get Directions',
  shareWhatsApp: 'Share on WhatsApp',
  scheduleTitle: 'Schedule & Highlights',
  participantsTitle: 'Featured People & Partners',
  venueTitle: 'Venue & Arrival',
  galleryTitle: 'Event Gallery',
  rsvpTitle: 'RSVP & Registration',
  guestbookTitle: 'Wishes & Guestbook',
  conciergeTitle: 'Aura+ Event Concierge',
  conciergePlaceholder: 'Ask about schedule, venue, attire, or registration...',
  conciergeAsk: 'Ask',
  submitRsvp: 'Confirm Response',
  fullName: 'Your Full Name',
  attending: 'Attending',
  maybe: 'Tentative',
  declined: 'Unable to Attend',
  guestsCount: 'Number of Guests',
  company: 'Company / Organization',
  designation: 'Job Title / Designation',
  email: 'Email Address',
  dietary: 'Dietary / Special Notes (Optional)',
  message: 'Personal Message (Optional)',
  sendWish: 'Send Message',
  days: 'Days',
  hours: 'Hours',
  mins: 'Mins',
  secs: 'Secs',
  rsvpSuccess: 'Thank you! Your response has been confirmed.',
  wishSuccess: 'Thank you! Your message has been sent to the host for review.',
  poweredBy: 'Powered by STARVNT EventVerse AI · StarVnt Entertainment',
  seatsLeft: 'spots remaining',
  capacityFull: 'Registration capacity reached',
  guestPassTitle: 'Your Personalized Guest Pass',
};

const BUILTIN_UI_STRINGS: Record<string, Partial<GuestUiStrings>> = {
  en: EN_UI,
  bn: {
    saveCalendar: 'ক্যালেন্ডারে সংরক্ষণ করুন',
    directions: 'গুগল ম্যাপে পথ দেখুন',
    shareWhatsApp: 'হোয়াটসঅ্যাপে শেয়ার করুন',
    scheduleTitle: 'অনুষ্ঠানসূচি',
    participantsTitle: 'বিশিষ্ট অতিথিবৃন্দ ও অংশীদার',
    venueTitle: 'অনুষ্ঠানের ঠিকানা',
    galleryTitle: 'স্মৃতির অ্যালবাম',
    rsvpTitle: 'উপস্থিতি নিশ্চিত করুন (RSVP)',
    guestbookTitle: 'শুভেচ্ছা ও আশীর্বাদ',
    conciergeTitle: 'Aura+ ইভেন্ট সহায়িকা',
    conciergePlaceholder: 'সময়সূচি, ঠিকানা বা পোশাক সম্পর্কে জিজ্ঞাসা করুন...',
    conciergeAsk: 'জিজ্ঞাসা করুন',
    submitRsvp: 'উপস্থিতি নিশ্চিত করুন',
    fullName: 'আপনার সম্পূর্ণ নাম',
    attending: 'উপস্থিত থাকব',
    maybe: 'সম্ভাব্য',
    declined: 'উপস্থিত থাকতে পারব না',
    guestsCount: 'অতিথির সংখ্যা',
    company: 'প্রতিষ্ঠান',
    designation: 'পদবি',
    email: 'ইমেল',
    dietary: 'খাবার বা বিশেষ নির্দেশনা (ঐচ্ছিক)',
    message: 'শুভেচ্ছা বার্তা (ঐচ্ছিক)',
    sendWish: 'শুভেচ্ছা পাঠান',
    days: 'দিন',
    hours: 'ঘণ্টা',
    mins: 'মিনিট',
    secs: 'সেকেন্ড',
    rsvpSuccess: 'ধন্যবাদ! আপনার উপস্থিতি সফলভাবে নথিভুক্ত হয়েছে।',
    wishSuccess: 'ধন্যবাদ! আপনার বার্তা আয়োজকের অনুমোদনের জন্য পাঠানো হয়েছে।',
    poweredBy: 'পরিকল্পনা ও ডিজিটাল অভিজ্ঞতায় — STARVNT EventVerse AI · StarVnt Entertainment',
    seatsLeft: 'টি আসন বাকি',
    capacityFull: 'আসন পূর্ণ হয়েছে',
    guestPassTitle: 'আপনার ব্যক্তিগত আমন্ত্রণ পাস',
  },
  hi: {
    saveCalendar: 'कैलेंडर में जोड़ें',
    directions: 'दिशा-निर्देश देखें',
    shareWhatsApp: 'व्हाट्सऐप पर साझा करें',
    scheduleTitle: 'कार्यक्रम सूची',
    participantsTitle: 'प्रमुख अतिथि व सहयोगी',
    venueTitle: 'कार्यक्रम स्थल',
    galleryTitle: 'फ़ोटो गैलरी',
    rsvpTitle: 'उपस्थिति की पुष्टि (RSVP)',
    guestbookTitle: 'शुभकामनाएँ एवं संदेश',
    conciergeTitle: 'Aura+ इवेंट सहायक',
    conciergePlaceholder: 'समय, स्थान या पंजीकरण के बारे में पूछें...',
    conciergeAsk: 'पूछें',
    submitRsvp: 'पुष्टि करें',
    fullName: 'आपका पूरा नाम',
    attending: 'उपस्थित रहूँगा/रहूँगी',
    maybe: 'संभवतः',
    declined: 'उपस्थित नहीं हो पाऊँगा/पाऊँगी',
    guestsCount: 'अतिथियों की संख्या',
    company: 'कंपनी / संस्था',
    designation: 'पद',
    email: 'ईमेल',
    dietary: 'भोजन या विशेष नोट (वैकल्पिक)',
    message: 'व्यक्तिगत संदेश (वैकल्पिक)',
    sendWish: 'संदेश भेजें',
    days: 'दिन',
    hours: 'घंटे',
    mins: 'मिनट',
    secs: 'सेकंड',
    rsvpSuccess: 'धन्यवाद! आपका पंजीकरण सफलतापूर्वक दर्ज हो गया है।',
    wishSuccess: 'धन्यवाद! आपका संदेश आयोजक की स्वीकृति हेतु भेजा गया है।',
    poweredBy: 'STARVNT EventVerse AI · StarVnt Entertainment द्वारा संचालित',
    seatsLeft: 'स्थान शेष',
    capacityFull: 'सभी स्थान भर चुके हैं',
    guestPassTitle: 'आपका व्यक्तिगत अतिथि पास',
  },
  ar: {
    saveCalendar: 'حفظ في التقويم',
    directions: 'الاتجاهات عبر الخرائط',
    shareWhatsApp: 'مشاركة عبر واتساب',
    scheduleTitle: 'جدول الفعالية',
    participantsTitle: 'الضيوف والشركاء',
    venueTitle: 'الموقع والعنوان',
    galleryTitle: 'معرض الصور',
    rsvpTitle: 'تأكيد الحضور والتسجيل',
    guestbookTitle: 'التهاني والرسائل',
    conciergeTitle: 'مساعد Aura+ للفعالية',
    conciergePlaceholder: 'اسأل عن المواعيد أو الموقع أو التسجيل...',
    conciergeAsk: 'اسأل',
    submitRsvp: 'تأكيد التسجيل',
    fullName: 'الاسم الكامل',
    attending: 'سأحضر',
    maybe: 'ربما',
    declined: 'أعتذر عن الحضور',
    guestsCount: 'عدد الضيوف',
    sendWish: 'إرسال التهنئة',
    days: 'أيام',
    hours: 'ساعات',
    mins: 'دقائق',
    secs: 'ثوانٍ',
    rsvpSuccess: 'شكراً لك! تم تأكيد تسجيلك بنجاح.',
    wishSuccess: 'شكراً لك! تم إرسال رسالتك للمراجعة.',
    guestPassTitle: 'بطاقة الدعوة الخاصة بك',
  },
  fr: {
    saveCalendar: 'Ajouter au calendrier',
    directions: 'Itinéraire',
    shareWhatsApp: 'Partager sur WhatsApp',
    scheduleTitle: 'Programme',
    participantsTitle: 'Intervenants & Partenaires',
    venueTitle: 'Lieu & Accès',
    galleryTitle: 'Galerie',
    rsvpTitle: 'RSVP & Inscription',
    guestbookTitle: 'Livre d’or',
    conciergeTitle: 'Concierge Aura+',
    submitRsvp: 'Confirmer',
    fullName: 'Nom complet',
    attending: 'Présent(e)',
    maybe: 'Peut-être',
    declined: 'Absent(e)',
    guestsCount: 'Nombre d’invités',
    sendWish: 'Envoyer',
    days: 'Jours',
    hours: 'Heures',
    mins: 'Min',
    secs: 'Sec',
    rsvpSuccess: 'Merci ! Votre réponse a été enregistrée.',
  },
  es: {
    saveCalendar: 'Guardar en calendario',
    directions: 'Cómo llegar',
    shareWhatsApp: 'Compartir en WhatsApp',
    scheduleTitle: 'Programa del evento',
    participantsTitle: 'Invitados y socios',
    venueTitle: 'Lugar y dirección',
    galleryTitle: 'Galería',
    rsvpTitle: 'Confirmación y Registro',
    guestbookTitle: 'Mensajes y buenos deseos',
    conciergeTitle: 'Asistente Aura+',
    submitRsvp: 'Confirmar asistencia',
    fullName: 'Nombre completo',
    attending: 'Asistiré',
    maybe: 'Tal vez',
    declined: 'No podré asistir',
    guestsCount: 'Número de invitados',
    sendWish: 'Enviar mensaje',
    days: 'Días',
    hours: 'Horas',
    mins: 'Min',
    secs: 'Seg',
    rsvpSuccess: '¡Gracias! Tu respuesta ha sido confirmada.',
  },
};

export function getGuestUiStrings(localeCode: string, overrides?: Partial<GuestUiStrings>): GuestUiStrings {
  const base = { ...EN_UI, ...(BUILTIN_UI_STRINGS[localeCode] || {}) };
  if (!overrides) return base;
  return { ...base, ...overrides };
}
