export type EventCategoryGroup = 'PERSONAL' | 'CORPORATE' | 'ENTERTAINMENT' | 'CUSTOM';
export type EventRsvpMode = 'PERSONAL_RSVP' | 'CORPORATE_REGISTRATION' | 'ENTERTAINMENT_TICKETS';

export interface CategoryFieldDef {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select';
  required?: boolean;
  translatable?: boolean;
  placeholder?: string;
  options?: string[];
}

export interface EventCategoryDef {
  key: string;
  group: EventCategoryGroup;
  label: string;
  description: string;
  rsvpMode: EventRsvpMode;
  ticketingEligible: boolean;
  defaultThemeFamily: 'WEDDING' | 'BIRTHDAY' | 'ANNIVERSARY' | 'CORPORATE' | 'ENTERTAINMENT' | 'UNIVERSAL';
  defaultTone: string;
  defaultSections: string[];
  fields: CategoryFieldDef[];
  popular?: boolean;
  childPrivacyNote?: boolean;
}

export const ALL_EVENT_SECTIONS = [
  { key: 'cover', label: 'Hero Cover & Countdown' },
  { key: 'intro', label: 'Event Introduction & Welcome' },
  { key: 'details', label: 'Category Highlights & People' },
  { key: 'schedule', label: 'Agenda / Ceremonies / Lineup' },
  { key: 'participants', label: 'Speakers / Artists / Hosts / Sponsors' },
  { key: 'venue', label: 'Venue & Google Maps' },
  { key: 'gallery', label: 'Media Gallery' },
  { key: 'rsvp', label: 'RSVP / Registration / Tickets' },
  { key: 'messages', label: 'Guestbook & Wishes' },
  { key: 'concierge', label: 'Aura+ AI Event Concierge' },
  { key: 'contact', label: 'Host Contact & Calendar' },
] as const;

const WEDDING_FIELDS: CategoryFieldDef[] = [
  { key: 'brideName', label: 'Bride Full Name', type: 'text', required: true, translatable: true, placeholder: 'Enter real bride name' },
  { key: 'groomName', label: 'Groom Full Name', type: 'text', required: true, translatable: true, placeholder: 'Enter real groom name' },
  { key: 'brideParents', label: 'Bride Parents / Family', type: 'text', translatable: true, placeholder: 'Daughter of...' },
  { key: 'groomParents', label: 'Groom Parents / Family', type: 'text', translatable: true, placeholder: 'Son of...' },
  { key: 'auspiciousTiming', label: 'Auspicious Timing / Lagna (Optional)', type: 'text', translatable: true, placeholder: 'e.g. 7:45 PM – 9:15 PM' },
  { key: 'coupleStory', label: 'Couple Story (Optional)', type: 'textarea', translatable: true, placeholder: 'Share your real story' },
  { key: 'dressCode', label: 'Dress Code (Optional)', type: 'text', translatable: true, placeholder: 'e.g. Traditional / Ethnic' },
  { key: 'culturalPreference', label: 'Cultural Preference (Optional — Explicitly Chosen)', type: 'text', translatable: true, placeholder: 'e.g. Bengali Heritage, Contemporary, Secular' },
];

const ANNIVERSARY_FIELDS: CategoryFieldDef[] = [
  { key: 'coupleNames', label: 'Couple Names', type: 'text', required: true, translatable: true, placeholder: 'Partner 1 & Partner 2' },
  { key: 'milestone', label: 'Anniversary Milestone', type: 'text', required: true, translatable: true, placeholder: 'e.g. 25th Silver Jubilee' },
  { key: 'marriageYear', label: 'Original Marriage Year (Optional)', type: 'text', translatable: false, placeholder: 'e.g. 2001' },
  { key: 'timelineNotes', label: 'Relationship Highlights (Optional)', type: 'textarea', translatable: true, placeholder: 'Memorable chapters together' },
  { key: 'dressCode', label: 'Dress Code (Optional)', type: 'text', translatable: true, placeholder: 'Formal / Festive' },
];

const BIRTHDAY_FIELDS: CategoryFieldDef[] = [
  { key: 'celebrantName', label: 'Celebrant Name', type: 'text', required: true, translatable: true, placeholder: 'Enter celebrant name' },
  { key: 'ageMilestone', label: 'Age / Milestone (Optional)', type: 'text', translatable: true, placeholder: 'Only if you choose to share' },
  { key: 'hostNames', label: 'Hosted By', type: 'text', translatable: true, placeholder: 'Family or host names' },
  { key: 'partyTheme', label: 'Party Theme / Dress Code (Optional)', type: 'text', translatable: true, placeholder: 'e.g. Black & Gold, Garden Party' },
  { key: 'activities', label: 'Activities & Cake Schedule (Optional)', type: 'textarea', translatable: true, placeholder: 'Cake cutting, games, dinner' },
  { key: 'giftNote', label: 'Gift Preference (Optional)', type: 'text', translatable: true, placeholder: 'e.g. Your presence is the best gift' },
];

const PERSONAL_GENERAL_FIELDS: CategoryFieldDef[] = [
  { key: 'honoreeNames', label: 'Honoree / Celebrant Name(s)', type: 'text', required: true, translatable: true, placeholder: 'Who are we celebrating?' },
  { key: 'hostNames', label: 'Hosted By', type: 'text', required: true, translatable: true, placeholder: 'Host family or individual' },
  { key: 'occasionNote', label: 'Occasion Highlights (Optional)', type: 'textarea', translatable: true, placeholder: 'Key details guests should know' },
  { key: 'dressCode', label: 'Dress Code (Optional)', type: 'text', translatable: true, placeholder: 'Optional attire note' },
];

const CORPORATE_FIELDS: CategoryFieldDef[] = [
  { key: 'organizationName', label: 'Company / Organization Name', type: 'text', required: true, translatable: false, placeholder: 'Official organization name' },
  { key: 'businessObjective', label: 'Event Objective / Overview', type: 'textarea', required: true, translatable: true, placeholder: 'Key themes and goals of this event' },
  { key: 'delegateGuidance', label: 'Delegate & Badge Instructions (Optional)', type: 'textarea', translatable: true, placeholder: 'Registration desk timing, ID requirements' },
  { key: 'dressCode', label: 'Business Attire (Optional)', type: 'text', translatable: true, placeholder: 'e.g. Business Formal / Smart Casual' },
  { key: 'sponsorSummary', label: 'Sponsors & Partners Note (Optional)', type: 'text', translatable: true, placeholder: 'Key sponsors or partners' },
];

const ENTERTAINMENT_FIELDS: CategoryFieldDef[] = [
  { key: 'organizerName', label: 'Organizer / Promoter Name', type: 'text', required: true, translatable: false, placeholder: 'Official organizer name' },
  { key: 'headlinerNames', label: 'Featured Artists / Performers', type: 'text', required: true, translatable: true, placeholder: 'Headline performers or acts' },
  { key: 'ageRestriction', label: 'Age Restriction / Entry Policy (Optional)', type: 'text', translatable: true, placeholder: 'e.g. All Ages / 18+ with Valid ID' },
  { key: 'gatesOpenNote', label: 'Doors & Entry Guidelines (Optional)', type: 'textarea', translatable: true, placeholder: 'Gate opening times, security rules' },
  { key: 'safetyNote', label: 'Safety & Accessibility Info (Optional)', type: 'text', translatable: true, placeholder: 'First aid, wheelchair access, parking' },
];

const CUSTOM_FIELDS: CategoryFieldDef[] = [
  { key: 'hostNames', label: 'Host / Organizer Name', type: 'text', required: true, translatable: true, placeholder: 'Who is hosting this event?' },
  { key: 'highlightSummary', label: 'Event Highlights', type: 'textarea', translatable: true, placeholder: 'Key highlights for guests' },
  { key: 'guestInstructions', label: 'Guest Instructions (Optional)', type: 'textarea', translatable: true, placeholder: 'Attire, arrival, or special notes' },
];

export const BUILTIN_EVENT_CATEGORIES: EventCategoryDef[] = [
  // Personal & Family
  {
    key: 'wedding',
    group: 'PERSONAL',
    label: 'Wedding',
    description: 'Multi-ceremony wedding websites with family details, lagna, RSVP, and cultural themes.',
    rsvpMode: 'PERSONAL_RSVP',
    ticketingEligible: false,
    defaultThemeFamily: 'WEDDING',
    defaultTone: 'Royal',
    defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'concierge', 'contact'],
    fields: WEDDING_FIELDS,
    popular: true,
  },
  {
    key: 'engagement',
    group: 'PERSONAL',
    label: 'Engagement',
    description: 'Ring ceremony & engagement celebrations with family introductions and RSVP.',
    rsvpMode: 'PERSONAL_RSVP',
    ticketingEligible: false,
    defaultThemeFamily: 'WEDDING',
    defaultTone: 'Romantic',
    defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'],
    fields: WEDDING_FIELDS,
    popular: true,
  },
  {
    key: 'reception',
    group: 'PERSONAL',
    label: 'Reception',
    description: 'Post-wedding banquet and reception invitations with directions and meal RSVP.',
    rsvpMode: 'PERSONAL_RSVP',
    ticketingEligible: false,
    defaultThemeFamily: 'WEDDING',
    defaultTone: 'Luxury',
    defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'],
    fields: WEDDING_FIELDS,
    popular: true,
  },
  {
    key: 'anniversary',
    group: 'PERSONAL',
    label: 'Anniversary',
    description: 'Milestone anniversaries with relationship timeline, memories, and family wishes.',
    rsvpMode: 'PERSONAL_RSVP',
    ticketingEligible: false,
    defaultThemeFamily: 'ANNIVERSARY',
    defaultTone: 'Emotional',
    defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'],
    fields: ANNIVERSARY_FIELDS,
    popular: true,
  },
  {
    key: 'birthday',
    group: 'PERSONAL',
    label: 'Birthday',
    description: 'Milestone birthdays and parties with activities, cake timing, and guest RSVP.',
    rsvpMode: 'PERSONAL_RSVP',
    ticketingEligible: false,
    defaultThemeFamily: 'BIRTHDAY',
    defaultTone: 'Festive',
    defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'],
    fields: BIRTHDAY_FIELDS,
    popular: true,
    childPrivacyNote: true,
  },
  { key: 'baby-shower', group: 'PERSONAL', label: 'Baby Shower', description: 'Warm family celebrations welcoming a new arrival.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'BIRTHDAY', defaultTone: 'Friendly', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS, popular: true, childPrivacyNote: true },
  { key: 'naming-ceremony', group: 'PERSONAL', label: 'Naming Ceremony', description: 'Traditional naming ceremony invitations for family and friends.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'WEDDING', defaultTone: 'Traditional', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS, childPrivacyNote: true },
  { key: 'rice-ceremony', group: 'PERSONAL', label: 'Rice Ceremony', description: 'Cultural rice ceremony (Annaprashan) celebration with auspicious timing and family RSVP.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'WEDDING', defaultTone: 'Traditional', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS, popular: true, childPrivacyNote: true },
  { key: 'housewarming', group: 'PERSONAL', label: 'Housewarming', description: 'New home celebration with map navigation and RSVP.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'ANNIVERSARY', defaultTone: 'Friendly', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS, popular: true },
  { key: 'family-gathering', group: 'PERSONAL', label: 'Family Gathering', description: 'Warm get-togethers, pujas, and family celebrations with simple RSVP.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'UNIVERSAL', defaultTone: 'Friendly', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS },
  { key: 'graduation', group: 'PERSONAL', label: 'Graduation', description: 'Academic milestone celebrations with family and peers.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'BIRTHDAY', defaultTone: 'Festive', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS },
  { key: 'retirement', group: 'PERSONAL', label: 'Retirement', description: 'Honoring a career milestone with colleagues and loved ones.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'ANNIVERSARY', defaultTone: 'Formal', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS },
  { key: 'family-reunion', group: 'PERSONAL', label: 'Family Reunion', description: 'Multi-generation gatherings with itinerary and shared gallery.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'ANNIVERSARY', defaultTone: 'Emotional', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS },
  { key: 'reunion', group: 'PERSONAL', label: 'Reunion', description: 'School, college, or friend reunions with photo memories and attendance RSVP.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'UNIVERSAL', defaultTone: 'Friendly', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS },
  { key: 'proposal', group: 'PERSONAL', label: 'Proposal & Private Celebration', description: 'Intimate celebration websites with private invite links.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'ANNIVERSARY', defaultTone: 'Romantic', defaultSections: ['cover', 'intro', 'details', 'venue', 'gallery', 'rsvp', 'contact'], fields: PERSONAL_GENERAL_FIELDS },
  { key: 'private-dinner', group: 'PERSONAL', label: 'Private Dinner', description: 'Curated dining invitations with dietary preferences and RSVP.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'ANNIVERSARY', defaultTone: 'Luxury', defaultSections: ['cover', 'intro', 'details', 'venue', 'rsvp', 'contact'], fields: PERSONAL_GENERAL_FIELDS },
  { key: 'private-party', group: 'PERSONAL', label: 'Private Party', description: 'House parties, cocktail evenings, and private celebrations with link-only sharing.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'BIRTHDAY', defaultTone: 'Festive', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS },
  { key: 'religious-ceremony', group: 'PERSONAL', label: 'Religious Ceremony', description: 'Spiritual and ceremonial gatherings with timing and venue guidance.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'WEDDING', defaultTone: 'Traditional', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS, popular: true },
  { key: 'school-event', group: 'PERSONAL', label: 'School Event', description: 'Annual days, parent-teacher meets, and school celebrations with guardian privacy defaults.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'UNIVERSAL', defaultTone: 'Friendly', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'rsvp', 'contact'], fields: PERSONAL_GENERAL_FIELDS, childPrivacyNote: true },
  { key: 'college-event', group: 'PERSONAL', label: 'College Event', description: 'Campus fests, freshers welcomes, farewells, and alumni evenings.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: false, defaultThemeFamily: 'ENTERTAINMENT', defaultTone: 'Youthful', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS },

  // Corporate & Business
  {
    key: 'corporate-event',
    group: 'CORPORATE',
    label: 'Corporate Event',
    description: 'Company gatherings, townhalls, offsites, and executive invitations.',
    rsvpMode: 'CORPORATE_REGISTRATION',
    ticketingEligible: true,
    defaultThemeFamily: 'CORPORATE',
    defaultTone: 'Professional',
    defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'concierge', 'contact'],
    fields: CORPORATE_FIELDS,
    popular: true,
  },
  {
    key: 'corporate-conference',
    group: 'CORPORATE',
    label: 'Conference',
    description: 'Executive conferences with multi-session agendas, speakers, sponsors, and delegate registration.',
    rsvpMode: 'CORPORATE_REGISTRATION',
    ticketingEligible: true,
    defaultThemeFamily: 'CORPORATE',
    defaultTone: 'Professional',
    defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'concierge', 'contact'],
    fields: CORPORATE_FIELDS,
    popular: true,
  },
  { key: 'mice', group: 'CORPORATE', label: 'MICE Event', description: 'Meetings, incentives, conferences, and exhibitions.', rsvpMode: 'CORPORATE_REGISTRATION', ticketingEligible: true, defaultThemeFamily: 'CORPORATE', defaultTone: 'Professional', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'concierge', 'contact'], fields: CORPORATE_FIELDS },
  { key: 'business-summit', group: 'CORPORATE', label: 'Business Summit', description: 'Leadership summits with keynote lineup and VIP delegate passes.', rsvpMode: 'CORPORATE_REGISTRATION', ticketingEligible: true, defaultThemeFamily: 'CORPORATE', defaultTone: 'Formal', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'concierge', 'contact'], fields: CORPORATE_FIELDS },
  { key: 'product-launch', group: 'CORPORATE', label: 'Product Launch', description: 'High-impact brand and product unveilings with media registration.', rsvpMode: 'CORPORATE_REGISTRATION', ticketingEligible: false, defaultThemeFamily: 'CORPORATE', defaultTone: 'Luxury', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'gallery', 'rsvp', 'contact'], fields: CORPORATE_FIELDS, popular: true },
  { key: 'award-ceremony', group: 'CORPORATE', label: 'Award Ceremony', description: 'Black-tie awards and recognition galas.', rsvpMode: 'CORPORATE_REGISTRATION', ticketingEligible: true, defaultThemeFamily: 'CORPORATE', defaultTone: 'Luxury', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'gallery', 'rsvp', 'contact'], fields: CORPORATE_FIELDS },
  { key: 'agm', group: 'CORPORATE', label: 'Annual General Meeting', description: 'Shareholder and board annual meetings.', rsvpMode: 'CORPORATE_REGISTRATION', ticketingEligible: false, defaultThemeFamily: 'CORPORATE', defaultTone: 'Formal', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'contact'], fields: CORPORATE_FIELDS },
  { key: 'exhibition', group: 'CORPORATE', label: 'Exhibition & Trade Show', description: 'Exhibitor showcases with delegate registration and QR entry.', rsvpMode: 'CORPORATE_REGISTRATION', ticketingEligible: true, defaultThemeFamily: 'CORPORATE', defaultTone: 'Professional', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'contact'], fields: CORPORATE_FIELDS },
  { key: 'networking', group: 'CORPORATE', label: 'Networking & Seminar', description: 'Focused business networking, workshops, and seminars.', rsvpMode: 'CORPORATE_REGISTRATION', ticketingEligible: true, defaultThemeFamily: 'CORPORATE', defaultTone: 'Professional', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'contact'], fields: CORPORATE_FIELDS },
  { key: 'dealer-meet', group: 'CORPORATE', label: 'Dealer Meet & Brand Activation', description: 'Partner, dealer, and employee appreciation events.', rsvpMode: 'CORPORATE_REGISTRATION', ticketingEligible: false, defaultThemeFamily: 'CORPORATE', defaultTone: 'Professional', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'contact'], fields: CORPORATE_FIELDS },

  // Entertainment & Public
  {
    key: 'music-concert',
    group: 'ENTERTAINMENT',
    label: 'Concert',
    description: 'Live concerts with artist lineup, gate times, age policy, and ticket categories.',
    rsvpMode: 'ENTERTAINMENT_TICKETS',
    ticketingEligible: true,
    defaultThemeFamily: 'ENTERTAINMENT',
    defaultTone: 'Festive',
    defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'gallery', 'rsvp', 'concierge', 'contact'],
    fields: ENTERTAINMENT_FIELDS,
    popular: true,
  },
  { key: 'festival', group: 'ENTERTAINMENT', label: 'Festival', description: 'Community festivals, Durga Puja pandals, cultural evenings, and seasonal celebrations.', rsvpMode: 'PERSONAL_RSVP', ticketingEligible: true, defaultThemeFamily: 'UNIVERSAL', defaultTone: 'Festive', defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'contact'], fields: PERSONAL_GENERAL_FIELDS, popular: true },
  { key: 'dj-night', group: 'ENTERTAINMENT', label: 'DJ Night & Club Event', description: 'Nightlife and electronic music showcases with entry passes.', rsvpMode: 'ENTERTAINMENT_TICKETS', ticketingEligible: true, defaultThemeFamily: 'ENTERTAINMENT', defaultTone: 'Youthful', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'contact'], fields: ENTERTAINMENT_FIELDS },
  { key: 'music-festival', group: 'ENTERTAINMENT', label: 'Music & Cultural Festival', description: 'Multi-stage festivals with full performance schedules and ticket tiers.', rsvpMode: 'ENTERTAINMENT_TICKETS', ticketingEligible: true, defaultThemeFamily: 'ENTERTAINMENT', defaultTone: 'Festive', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'gallery', 'rsvp', 'concierge', 'contact'], fields: ENTERTAINMENT_FIELDS },
  { key: 'fashion-show', group: 'ENTERTAINMENT', label: 'Fashion Show', description: 'Runway showcases with designer lineup and front-row passes.', rsvpMode: 'ENTERTAINMENT_TICKETS', ticketingEligible: true, defaultThemeFamily: 'CORPORATE', defaultTone: 'Luxury', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'gallery', 'rsvp', 'contact'], fields: ENTERTAINMENT_FIELDS },
  { key: 'standup-theatre', group: 'ENTERTAINMENT', label: 'Stand-up Comedy & Theatre', description: 'Live stage performances with seating tiers and entry timing.', rsvpMode: 'ENTERTAINMENT_TICKETS', ticketingEligible: true, defaultThemeFamily: 'ENTERTAINMENT', defaultTone: 'Friendly', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'contact'], fields: ENTERTAINMENT_FIELDS },
  { key: 'sports-charity', group: 'ENTERTAINMENT', label: 'Sports, Community & Charity', description: 'Public gatherings, charity fundraisers, and food or sports festivals.', rsvpMode: 'ENTERTAINMENT_TICKETS', ticketingEligible: true, defaultThemeFamily: 'ENTERTAINMENT', defaultTone: 'Friendly', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'venue', 'rsvp', 'messages', 'contact'], fields: ENTERTAINMENT_FIELDS },
  { key: 'virtual-hybrid', group: 'ENTERTAINMENT', label: 'Virtual & Hybrid Event', description: 'Online and hybrid broadcasts with international timezone clarity.', rsvpMode: 'CORPORATE_REGISTRATION', ticketingEligible: true, defaultThemeFamily: 'CORPORATE', defaultTone: 'Professional', defaultSections: ['cover', 'intro', 'details', 'schedule', 'participants', 'rsvp', 'concierge', 'contact'], fields: CORPORATE_FIELDS },

  // Custom
  {
    key: 'custom-event',
    group: 'CUSTOM',
    label: 'Custom Event',
    description: 'Flexible event schema for any celebration or gathering.',
    rsvpMode: 'PERSONAL_RSVP',
    ticketingEligible: true,
    defaultThemeFamily: 'UNIVERSAL',
    defaultTone: 'Friendly',
    defaultSections: ['cover', 'intro', 'details', 'schedule', 'venue', 'gallery', 'rsvp', 'messages', 'concierge', 'contact'],
    fields: CUSTOM_FIELDS,
    popular: true,
  },
];

export function getCategoryDef(key: string): EventCategoryDef {
  return BUILTIN_EVENT_CATEGORIES.find((c) => c.key === key) || BUILTIN_EVENT_CATEGORIES[BUILTIN_EVENT_CATEGORIES.length - 1];
}
