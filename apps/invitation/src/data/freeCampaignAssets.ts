export interface TrilingualAdCopy {
  headline: string;
  description: string;
  primaryText: string;
  cta: string;
}

export interface FreeCampaignVisual {
  id: string;
  number: string;
  title: string;
  pillar: string;
  imageUrl: string;
  downloadName: string;
  resolution: '1080 × 1350 px';
  aspectRatio: '4:5';
  onImageHeadline: string;
  onImageHero: string;
  onImageSupporting: string;
  onImageCta: string;
  visualDescription: string;
  copy: {
    en: TrilingualAdCopy;
    bn: TrilingualAdCopy;
    hinglish: TrilingualAdCopy;
  };
}

export const MANDATORY_CAMPAIGN_FOOTER = {
  brand: 'STARVNT INVITE',
  poweredBy: 'Powered by Aura+ AI',
  company: 'An Experience by STARVNT Entertainment',
  authNotice: 'Free account required to create invitations.',
  disclosure:
    'Digital invitation creation, curated designs, and Aura+ creation tools are free with a registered STARVNT account. Published guest links are viewable without guest sign-in based on host privacy settings. Optional vendor marketplace bookings and third-party event services are separate and billed transparently.',
};

export const FREE_CAMPAIGN_VISUALS: FreeCampaignVisual[] = [
  {
    id: 'visual-01',
    number: '01',
    title: 'FREE Brand Launch',
    pillar: 'Hero Flagship Acquisition',
    imageUrl: '/campaign/starvnt-invite-free-01.png',
    downloadName: 'STARVNT-INVITE-01-FREE-Brand-Launch-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'CREATE YOUR DIGITAL INVITATION',
    onImageHero: '100% FREE',
    onImageSupporting: 'Zero Cost. Premium Experience.',
    onImageCta: 'SIGN UP & CREATE FREE',
    visualDescription:
      'Luxury matte-black smartphone emerging from a beveled brushed-gold envelope lined with royal maroon velvet, showcasing an ivory-and-gold digital invitation.',
    copy: {
      en: {
        headline: 'Create Your Digital Invitation — 100% FREE',
        description: 'Zero cost, zero coding, zero design skills needed. Free account required.',
        primaryText:
          'Don’t just send a plain message—create an unforgettable digital invitation 100% FREE with STARVNT INVITE. No coding or graphic design skills needed. Sign up for your free account, add your real event details and photos, pick a luxury theme, and share your live link instantly. Guests view without installing any app. Free account required to create invitations.',
        cta: 'Sign Up & Create Free',
      },
      bn: {
        headline: 'আপনার ডিজিটাল নিমন্ত্রণপত্র তৈরি করুন — ১০০% ফ্রি',
        description: 'কোনো খরচ নেই, কোডিং বা ডিজাইন জানার দরকার নেই। ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        primaryText:
          'শুধু সাধারণ মেসেজ নয়—STARVNT INVITE-এ তৈরি করুন প্রিমিয়াম ডিজিটাল নিমন্ত্রণপত্র একদম ১০০% ফ্রি। কোনো কোডিং বা গ্রাফিক ডিজাইন দক্ষতার প্রয়োজন নেই। আপনার ফ্রি অ্যাকাউন্ট তৈরি করুন, অনুষ্ঠানের তথ্য ও ছবি দিন, সুন্দর ডিজাইন বেছে নিন এবং মুহূর্তেই শেয়ার করুন। অতিথিরা কোনো অ্যাপ ছাড়াই দেখতে পারবেন। নিমন্ত্রণপত্র তৈরি করতে ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        cta: 'ফ্রি সাইন আপ করুন ও তৈরি শুরু করুন',
      },
      hinglish: {
        headline: 'Apna Digital Invitation Banayein — 100% FREE',
        description: 'Zero cost, zero coding, zero design skills. Free account required.',
        primaryText:
          'Ab plain text invite nahi—STARVNT INVITE ke saath apna luxury digital invitation banayein 100% FREE. Na coding ki zaroorat, na graphic design skills ki. Apna free account banayein, event details aur real photos add karein, premium theme chunein aur link turant share karein. Guests bina app install kiye dekh sakte hain. Free account required to create invitations.',
        cta: 'Sign Up Free & Start Creating',
      },
    },
  },
  {
    id: 'visual-02',
    number: '02',
    title: 'Cost-Saving Awareness',
    pillar: 'Digital vs Printed Value Shift',
    imageUrl: '/campaign/starvnt-invite-free-02.png',
    downloadName: 'STARVNT-INVITE-02-Cost-Saving-FREE-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'WHY PAY FOR INVITATIONS?',
    onImageHero: 'CREATE YOURS FREE.',
    onImageSupporting: 'Go Digital. Celebrate Smarter.',
    onImageCta: 'CREATE YOUR FREE ACCOUNT',
    visualDescription:
      'Traditional embossed maroon-and-gold paper invitation cards dissolving into shimmering gold light ribbons flowing into a modern smartphone digital invitation.',
    copy: {
      en: {
        headline: 'Why Pay for Invitations? Create Yours FREE.',
        description: 'Go digital, save printing hassle, and update event details anytime. Free account required.',
        primaryText:
          'Skip printing delays and costly redesigns. With STARVNT INVITE, you can build a luxury mobile-ready digital invitation with interactive maps, event schedules, and live guest RSVPs—100% FREE. Register your free account today and celebrate smarter. Free account required to create invitations.',
        cta: 'Create Your Free Account',
      },
      bn: {
        headline: 'নিমন্ত্রণপত্রের জন্য কেন টাকা দেবেন? তৈরি করুন সম্পূর্ণ ফ্রি।',
        description: 'ডিজিটাল হোন, স্মার্টভাবে উদযাপন করুন। ফ্রি অ্যাকাউন্ট তৈরি করে শুরু করুন।',
        primaryText:
          'প্রিন্টিংয়ের ঝামেলা ও অপ্রয়োজনীয় খরচ এড়িয়ে চলুন। STARVNT INVITE-এ তৈরি করুন আধুনিক ডিজিটাল নিমন্ত্রণপত্র—সাথে থাকছে গুগল ম্যাপ লোকেশন, অনুষ্ঠানের সময়সূচি ও লাইভ RSVP, একদম ১০০% ফ্রি। আজই আপনার ফ্রি অ্যাকাউন্ট তৈরি করুন। নিমন্ত্রণপত্র তৈরি করতে ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        cta: 'আপনার ফ্রি অ্যাকাউন্ট তৈরি করুন',
      },
      hinglish: {
        headline: 'Invitations Ke Liye Kyun Pay Karein? Apna Banayein FREE.',
        description: 'Go digital, celebrate smarter. Free account banayein aur start karein.',
        primaryText:
          'Printing ke kharche aur delays ko kahein alvida. STARVNT INVITE par banayein apna elegant digital invitation—maps, schedule aur live RSVP ke saath, 100% FREE. Aaj hi apna free account create karein aur smart tareeke se invite bhejein. Free account required to create invitations.',
        cta: 'Create Your Free Account',
      },
    },
  },
  {
    id: 'visual-03',
    number: '03',
    title: 'Universal FREE Platform',
    pillar: 'Every Celebration Supported',
    imageUrl: '/campaign/starvnt-invite-free-03.png',
    downloadName: 'STARVNT-INVITE-03-Universal-FREE-Platform-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'EVERY EVENT.',
    onImageHero: 'ONE FREE PLATFORM.',
    onImageSupporting: 'Wedding • Birthday • Anniversary • Corporate • More',
    onImageCta: 'REGISTER FREE',
    visualDescription:
      'Four angled luxury smartphones in a floating exhibition displaying Wedding, Birthday, Corporate, and Anniversary invitation designs on midnight black.',
    copy: {
      en: {
        headline: 'Every Event. One FREE Platform.',
        description: 'Weddings, birthdays, rice ceremonies, anniversaries, corporate galas & more—100% FREE.',
        primaryText:
          'From intimate family milestones to grand weddings, birthdays, baby showers, rice ceremonies, housewarmings, and corporate summits—STARVNT INVITE supports every celebration on one 100% FREE platform. Register your free account and craft an invitation tailored to your occasion. Free account required to create invitations.',
        cta: 'Register Free',
      },
      bn: {
        headline: 'যেকোনো অনুষ্ঠান। একটিই ফ্রি প্ল্যাটফর্ম।',
        description: 'বিয়ে, জন্মদিন, অন্নপ্রাশন, বিবাহবার্ষিকী, কর্পোরেট ইভেন্ট—সবকিছুর নিমন্ত্রণপত্র ১০০% ফ্রি।',
        primaryText:
          'বিয়ে, বৌভাত, জন্মদিন, অন্নপ্রাশন, গৃহপ্রবেশ, বিবাহবার্ষিকী কিংবা কর্পোরেট অনুষ্ঠান—প্রতিটি উদযাপনের জন্য একটিই প্রিমিয়াম ও ১০০% ফ্রি প্ল্যাটফর্ম: STARVNT INVITE। ফ্রি রেজিস্ট্রেশন করুন এবং আপনার অনুষ্ঠানের উপযোগী ডিজিটাল নিমন্ত্রণপত্র তৈরি করুন। নিমন্ত্রণপত্র তৈরি করতে ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        cta: 'ফ্রি রেজিস্টার করুন',
      },
      hinglish: {
        headline: 'Har Event Ke Liye Ek Hi FREE Platform.',
        description: 'Wedding, Birthday, Anniversary, Housewarming, Corporate & more — 100% FREE.',
        primaryText:
          'Shaadi ho, birthday party, anniversary, baby shower, housewarming ya corporate event—STARVNT INVITE par har celebration ke liye digital invitation banana 100% FREE hai. Free register karein aur apne occasion ke hisaab se premium invite banayein. Free account required to create invitations.',
        cta: 'Register Free',
      },
    },
  },
  {
    id: 'visual-04',
    number: '04',
    title: 'Simple and FREE',
    pillar: 'Zero Friction Guided Experience',
    imageUrl: '/campaign/starvnt-invite-free-04.png',
    downloadName: 'STARVNT-INVITE-04-Simple-and-FREE-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'NO CODING. NO DESIGNING.',
    onImageHero: 'NO COST.',
    onImageSupporting: 'Enter Details. Choose Design. Publish & Share.',
    onImageCta: 'START CREATING FREE',
    visualDescription:
      'Three luxury gold-trimmed smartphones stepping through Step 01 Enter Details, Step 02 Choose Design, and Step 03 Publish & Share.',
    copy: {
      en: {
        headline: 'No Coding. No Designing. No Cost.',
        description: 'Sign up free, enter your details, choose a luxury design, and publish in minutes.',
        primaryText:
          'As simple as sending a message, as polished as a custom event website. Sign up for your free STARVNT account, enter your event details step by step, pick a signature design, and publish your live invitation link—100% FREE. Free account required to create invitations.',
        cta: 'Start Creating Free',
      },
      bn: {
        headline: 'কোনো কোডিং নয়। ডিজাইনিং নয়। কোনো খরচও নয়।',
        description: 'তথ্য দিন, ডিজাইন বাছুন, পাবলিশ ও শেয়ার করুন—সম্পূর্ণ সহজ ও ১০০% ফ্রি।',
        primaryText:
          'হোয়াটসঅ্যাপ মেসেজ পাঠানোর মতোই সহজ, আর প্রফেশনাল ইভেন্ট ওয়েবসাইটের মতোই সুন্দর। আপনার ফ্রি STARVNT অ্যাকাউন্টে লগইন করুন, ধাপে ধাপে অনুষ্ঠানের তথ্য দিন, পছন্দের ডিজাইন বেছে নিন এবং পাবলিশ করে শেয়ার করুন—১০০% ফ্রি। নিমন্ত্রণপত্র তৈরি করতে ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        cta: 'ফ্রি তৈরি শুরু করুন',
      },
      hinglish: {
        headline: 'No Coding. No Designing. No Cost.',
        description: 'Details dalein, design chunein, publish aur share karein — bilkul FREE.',
        primaryText:
          'WhatsApp message bhejne jitna aasaan, aur professional event website jitna sundar. Apna free STARVNT account register karein, step-by-step event details bharein, apna favorite design select karein aur live invite share karein—100% FREE. Free account required to create invitations.',
        cta: 'Start Creating Free',
      },
    },
  },
  {
    id: 'visual-05',
    number: '05',
    title: 'FREE Aura+ AI',
    pillar: 'Voice & Conversational AI Creation',
    imageUrl: '/campaign/starvnt-invite-free-05.png',
    downloadName: 'STARVNT-INVITE-05-FREE-Aura-AI-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'JUST SPEAK. AURA+ CREATES.',
    onImageHero: 'FREE AI-POWERED INVITATIONS',
    onImageSupporting: 'Your Voice. Your Celebration.',
    onImageCta: 'SIGN UP & TRY AURA+',
    visualDescription:
      'Futuristic sculpted metallic gold and cosmic violet Aura+ AI light orb flowing golden soundwaves into a tilted smartphone displaying a luxury invitation.',
    copy: {
      en: {
        headline: 'Just Speak. Aura+ Creates. FREE AI-Powered Invitations.',
        description: 'Tell Aura+ about your event by voice or chat—never invents missing facts. Free account required.',
        primaryText:
          'Hate filling long forms? Sign up for your free account and simply speak or chat with Aura+ AI. Aura+ asks one clear question at a time, organizes your real event details, recommends a fitting design, and helps prepare your invitation—100% FREE. Free account required to access Aura+ AI tools.',
        cta: 'Sign Up & Try Aura+',
      },
      bn: {
        headline: 'শুধু বলুন। Aura+ তৈরি করে দেবে। ফ্রি AI নিমন্ত্রণপত্র।',
        description: 'আপনার কণ্ঠস্বর বা চ্যাটের মাধ্যমে সহজেই সাজিয়ে নিন নিমন্ত্রণপত্র। ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        primaryText:
          'লম্বা ফর্ম পূরণ করার ঝামেলা নেই। ফ্রি অ্যাকাউন্ট তৈরি করে কথা বলুন Aura+ AI-এর সাথে। Aura+ একটি করে সহজ প্রশ্ন করবে, আপনার দেওয়া সঠিক তথ্য গুছিয়ে দেবে, মানানসই ডিজাইন সাজেস্ট করবে এবং আপনার ভাষায় নিমন্ত্রণপত্র প্রস্তুত করতে সাহায্য করবে—সম্পূর্ণ ফ্রি। Aura+ ব্যবহার করতে ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        cta: 'সাইন আপ করুন ও Aura+ ব্যবহার করুন',
      },
      hinglish: {
        headline: 'Bas Boliye. Aura+ Banayega. FREE AI-Powered Invitations.',
        description: 'Apni awaaz ya chat se banayein digital invite — Aura+ AI ke saath FREE.',
        primaryText:
          'Lambe forms bharne ka jhanjhat chhodiye. Apna free STARVNT account banayein aur Aura+ AI se baat karke ya bolkar apna invitation taiyaar karein. Aura+ ek-ek simple sawaal poochta hai, aapki real details organize karta hai aur best design recommend karta hai—100% FREE. Free account required.',
        cta: 'Sign Up & Try Aura+',
      },
    },
  },
  {
    id: 'visual-06',
    number: '06',
    title: 'FREE Multilingual Invitations',
    pillar: '28 Indian & Global Languages',
    imageUrl: '/campaign/starvnt-invite-free-06.png',
    downloadName: 'STARVNT-INVITE-06-FREE-Multilingual-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'YOUR LANGUAGE. YOUR INVITATION.',
    onImageHero: 'ABSOLUTELY FREE',
    onImageSupporting: 'English • বাংলা • हिन्दी • More',
    onImageCta: 'CREATE IN YOUR LANGUAGE',
    visualDescription:
      'Three flagship smartphones glowing side by side with a luminous golden unity arc, displaying the same luxury invitation across English, Bengali, and Hindi.',
    copy: {
      en: {
        headline: 'Your Language. Your Invitation. Absolutely FREE.',
        description: 'Enter details in English and invite guests in English, Bengali, Hindi & 25+ more languages.',
        primaryText:
          'Welcome every guest in the language closest to their heart. Enter your details once in simple English and publish your invitation in English, বাংলা, हिन्दी, and more Indian and global languages—with clean side-by-side editing and zero cost. Free account required to create invitations.',
        cta: 'Create in Your Language',
      },
      bn: {
        headline: 'আপনার ভাষা। আপনার নিমন্ত্রণপত্র। সম্পূর্ণ ফ্রি।',
        description: 'ইংরেজি, বাংলা, হিন্দি-সহ একাধিক ভাষায় তৈরি করুন প্রিমিয়াম ডিজিটাল ইনভাইট—একদম ফ্রি।',
        primaryText:
          'প্রতিটি অতিথিকে আমন্ত্রণ জানান তাঁদের পছন্দের ভাষায়। সহজ ইংরেজিতে তথ্য লিখুন আর প্রকাশ করুন বাংলা, ইংরেজি, হিন্দি-সহ বহু ভারতীয় ও আন্তর্জাতিক ভাষায়—সম্পূর্ণ ফ্রি। প্রতিটি শব্দ নিজে যাচাই ও এডিট করার সুবিধাও থাকছে। নিমন্ত্রণপত্র তৈরি করতে ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        cta: 'আপনার ভাষায় তৈরি করুন',
      },
      hinglish: {
        headline: 'Aapki Bhasha. Aapka Invitation. Bilkul FREE.',
        description: 'English, বাংলা, हिन्दी aur 25+ languages mein banayein apna invite — 100% FREE.',
        primaryText:
          'Apne har guest ko unki apni bhasha mein welcome karein. Bas simple English mein event details enter karein aur English, বাংলা, हिन्दी ya aur bhi Indian & global languages mein apna invitation publish karein—side-by-side editing ke saath, 100% FREE. Free account required.',
        cta: 'Create in Your Language',
      },
    },
  },
  {
    id: 'visual-07',
    number: '07',
    title: 'FREE Premium Designs',
    pillar: 'STARVNT Signature Collection',
    imageUrl: '/campaign/starvnt-invite-free-07.png',
    downloadName: 'STARVNT-INVITE-07-FREE-Premium-Designs-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'PREMIUM DESIGNS.',
    onImageHero: 'ZERO COST.',
    onImageSupporting: 'The STARVNT Signature Collection.',
    onImageCta: 'EXPLORE FREE DESIGNS',
    visualDescription:
      'Museum gallery exhibition of four signature STARVNT design styles—Royal Heritage, Botanical Floral, Modern Minimal, and Evening Cinematic—in brushed gold frames.',
    copy: {
      en: {
        headline: 'Premium Designs. Zero Cost. The STARVNT Signature Collection.',
        description: 'Explore 31 curated Royal, Floral, Minimal & Cinematic themes—free with your account.',
        primaryText:
          'Free should never look ordinary. Browse the STARVNT Signature Collection featuring 31 curated Royal, Floral, Minimal, and Cinematic invitation themes—all mobile-first, readable, and crafted for real celebrations at zero cost. Sign up free to customize your favorite design.',
        cta: 'Explore Free Designs',
      },
      bn: {
        headline: 'প্রিমিয়াম ডিজাইন। শূন্য খরচ। STARVNT সিগনেচার কালেকশন।',
        description: 'রয়্যাল, ফ্লোরাল, মিনিমাল ও সিনেম্যাটিক—৩১টি নির্বাচিত থিম সম্পূর্ণ ফ্রি।',
        primaryText:
          'ফ্রি মানেই সাধারণ নয়। ঘুরে দেখুন STARVNT সিগনেচার কালেকশনের ৩১টি প্রিমিয়াম রয়্যাল, ফ্লোরাল, মিনিমাল ও সিনেম্যাটিক নিমন্ত্রণপত্রের ডিজাইন—প্রতিটিই মোবাইল-ফ্রেন্ডলি ও রুচিশীল। আপনার ফ্রি অ্যাকাউন্ট তৈরি করে পছন্দের ডিজাইন কাস্টমাইজ করুন।',
        cta: 'ফ্রি ডিজাইন দেখুন',
      },
      hinglish: {
        headline: 'Premium Designs. Zero Cost. The STARVNT Signature Collection.',
        description: 'Royal, Floral, Minimal aur Cinematic — 31 curated themes bilkul FREE.',
        primaryText:
          'Free hone ka matlab simple ya boring bilkul nahi. Explore karein STARVNT Signature Collection ke 31 curated Royal, Floral, Minimal aur Cinematic invitation designs—har screen par luxury look ke saath, zero cost par. Free account banayein aur apna design customize karein.',
        cta: 'Explore Free Designs',
      },
    },
  },
  {
    id: 'visual-08',
    number: '08',
    title: 'FREE Personalized Invitations',
    pillar: 'Real Photos & Emotional Storytelling',
    imageUrl: '/campaign/starvnt-invite-free-08.png',
    downloadName: 'STARVNT-INVITE-08-FREE-Personalized-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'YOUR PHOTOS. YOUR STORY.',
    onImageHero: 'YOUR FREE INVITATION',
    onImageSupporting: 'Turn Your Memories Into an Experience.',
    onImageCta: 'CREATE YOUR FREE INVITATION',
    visualDescription:
      'Gilded personal memory frames flowing along luminous golden ribbons into a central flagship smartphone presenting a cinematic digital celebration story.',
    copy: {
      en: {
        headline: 'Your Photos. Your Story. Your FREE Invitation.',
        description: 'Upload your real photos and videos to create a personal celebration page—100% FREE.',
        primaryText:
          'Every celebration is personal. Upload your real photographs, cover portrait, and event story into a refined digital invitation with privacy-first unlisted links by default—100% FREE when you register your account. Free account required to create invitations.',
        cta: 'Create Your Free Invitation',
      },
      bn: {
        headline: 'আপনার ছবি। আপনার গল্প। আপনার ফ্রি নিমন্ত্রণপত্র।',
        description: 'আপনার আসল ছবি ও প্রিয় মুহূর্ত দিয়ে তৈরি করুন ব্যক্তিগত ডিজিটাল নিমন্ত্রণপত্র—১০০% ফ্রি।',
        primaryText:
          'প্রতিটি উদযাপনের পেছনে থাকে আপনার নিজস্ব গল্প। আপনার আসল ছবি, কভার পোর্ট্রেট ও অনুষ্ঠানের বিবরণ যোগ করে তৈরি করুন এক অনন্য ডিজিটাল অভিজ্ঞতা—ডিফল্ট প্রাইভেসি সুরক্ষাসহ একদম ১০০% ফ্রি। তৈরি শুরু করতে ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        cta: 'আপনার ফ্রি নিমন্ত্রণপত্র তৈরি করুন',
      },
      hinglish: {
        headline: 'Aapki Photos. Aapki Story. Aapka FREE Invitation.',
        description: 'Apni real photos aur memories ko banayein ek luxury digital invite — 100% FREE.',
        primaryText:
          'Har celebration ki apni khaas kahaani hoti hai. Apni real photos, cover portrait aur event story upload karke banayein ek personalized digital invitation—privacy-first unlisted links ke saath, 100% FREE. Free account required to create invitations.',
        cta: 'Create Your Free Invitation',
      },
    },
  },
  {
    id: 'visual-09',
    number: '09',
    title: 'FREE Creation and Sharing',
    pillar: 'WhatsApp, QR, RSVP & Directions',
    imageUrl: '/campaign/starvnt-invite-free-09.png',
    downloadName: 'STARVNT-INVITE-09-FREE-Share-Everywhere-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'CREATE FREE.',
    onImageHero: 'SHARE EVERYWHERE.',
    onImageSupporting: 'WhatsApp • QR Code • RSVP • Directions',
    onImageCta: 'REGISTER & START CREATING',
    visualDescription:
      'Central luxury invitation smartphone connected by golden orbital arcs to four guest devices highlighting WhatsApp sharing, QR code, Live RSVP, and Google Maps Directions.',
    copy: {
      en: {
        headline: 'Create FREE. Share Everywhere — WhatsApp, QR Code, RSVP & Directions.',
        description: 'One live link for guests with no app install needed. Free host account required.',
        primaryText:
          'Publish once and share effortlessly everywhere. Send your STARVNT invitation on WhatsApp, download a high-resolution QR code and printable card, guide guests with one-tap Google Maps directions, and track real RSVPs in your private dashboard—all 100% FREE with your registered account.',
        cta: 'Register & Start Creating',
      },
      bn: {
        headline: 'ফ্রি তৈরি করুন। সব জায়গায় শেয়ার করুন।',
        description: 'হোয়াটসঅ্যাপ, QR কোড, লাইভ RSVP ও গুগল ম্যাপ ডিরেকশন—সব একসাথে একদম ফ্রি।',
        primaryText:
          'একবার পাবলিশ করুন আর সহজেই সবার কাছে পৌঁছে দিন। হোয়াটসঅ্যাপে লিংক শেয়ার করুন, QR কোড ও প্রিন্টেবল কার্ড ডাউনলোড করুন, গুগল ম্যাপের মাধ্যমে লোকেশন দিন এবং অতিথিদের আসল RSVP ট্র্যাক করুন—সবকিছুই ১০০% ফ্রি। নিমন্ত্রণপত্র তৈরি করতে ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        cta: 'রেজিস্টার করুন ও তৈরি শুরু করুন',
      },
      hinglish: {
        headline: 'Create FREE. Share Everywhere — WhatsApp, QR, RSVP & Directions.',
        description: 'Ek live link, zero guest app install, aur real RSVP tracking — 100% FREE.',
        primaryText:
          'Ek baar publish karein aur har jagah share karein. WhatsApp par instant link bhejein, printable card aur QR code download karein, Google Maps directions add karein aur live RSVPs track karein—bilkul 100% FREE. Free account required to create invitations.',
        cta: 'Register & Start Creating',
      },
    },
  },
  {
    id: 'visual-10',
    number: '10',
    title: 'Final Conversion',
    pillar: 'Direct Free Account Acquisition',
    imageUrl: '/campaign/starvnt-invite-free-10.png',
    downloadName: 'STARVNT-INVITE-10-Final-Conversion-100-FREE-1080x1350.png',
    resolution: '1080 × 1350 px',
    aspectRatio: '4:5',
    onImageHeadline: 'LET YOUR CELEBRATION BEGIN.',
    onImageHero: '100% FREE',
    onImageSupporting: 'Your Event. Your Language. Your Style.',
    onImageCta: 'SIGN UP FREE NOW',
    visualDescription:
      'Grand finale centerpiece featuring an embossed gold wax-sealed envelope, glowing luxury smartphone, floating gilded invitation cards, and a luminous gold-violet Aura+ AI halo.',
    copy: {
      en: {
        headline: 'Let Your Celebration Begin — 100% FREE.',
        description: 'Your Event. Your Language. Your Style. Free Account Required.',
        primaryText:
          'Premium Experience. Zero Cost. Free Registration. Create your digital invitation for weddings, birthdays, anniversaries, family gatherings, or corporate events with STARVNT INVITE & Aura+ AI—100% FREE. Sign up for your free account now and don’t just invite—create an experience. Free account required to create invitations.',
        cta: 'Sign Up Free Now',
      },
      bn: {
        headline: 'আপনার উদযাপন শুরু হোক — ১০০% ফ্রি।',
        description: 'আপনার অনুষ্ঠান। আপনার ভাষা। আপনার স্টাইল। ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        primaryText:
          'প্রিমিয়াম অভিজ্ঞতা। শূন্য খরচ। ফ্রি রেজিস্ট্রেশন। STARVNT INVITE ও Aura+ AI-এর সাথে তৈরি করুন আপনার অনুষ্ঠানের অনন্য ডিজিটাল নিমন্ত্রণপত্র—১০০% ফ্রি। এখনই ফ্রি সাইন আপ করুন। STARVNT INVITE — শুধু নিমন্ত্রণ নয়, তৈরি করুন এক স্মরণীয় অভিজ্ঞতা। নিমন্ত্রণপত্র তৈরি করতে ফ্রি অ্যাকাউন্ট প্রয়োজন।',
        cta: 'এখনই ফ্রি সাইন আপ করুন',
      },
      hinglish: {
        headline: 'Let Your Celebration Begin — 100% FREE.',
        description: 'Aapka Event. Aapki Bhasha. Aapka Style. Free Account Required.',
        primaryText:
          'Premium Experience. Zero Cost. Free Registration. STARVNT INVITE aur Aura+ AI ke saath apna digital invitation banayein 100% FREE—aapke event, aapki bhasha aur aapke style mein. Abhi free sign up karein. STARVNT INVITE — Don’t Just Invite. Create an Experience. Free account required to create invitations.',
        cta: 'Sign Up Free Now',
      },
    },
  },
];
