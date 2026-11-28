import { EVENT_TYPE_PARENTS, findEventType } from '../../../../shared/eventTypes.js';
export { EVENT_TYPES, EVENT_TYPE_LABELS } from '../../../../shared/eventTypes.js';
import { VENDOR_CATEGORIES, findVendorCategory } from '../../common/vendorCategories.js';
/**
 * Event plan templates, category labels and budget ranges (Blueprint §3).
 * Code constants: templates are suggestions (RECOMMENDED), never business state.
 */

export const EVENT_PLAN_TEMPLATES = {
  wedding: {
    essential: ['venue', 'catering', 'photography', 'decor', 'makeup', 'sound', 'ceremony'],
    recommended: ['transport', 'accommodation', 'hospitality', 'invitation', 'anchor', 'entertainment'],
    optional: ['photo_booth', 'special_effects', 'live_streaming'],
  },
  birthday: {
    essential: ['venue', 'catering', 'decor', 'cake'],
    recommended: ['photography', 'entertainment', 'anchor', 'sound'],
    optional: ['photo_booth', 'special_effects'],
  },
  corporate: {
    essential: ['venue', 'catering', 'sound', 'corporate_production'],
    recommended: ['photography', 'anchor', 'accommodation', 'transport'],
    optional: ['live_streaming', 'special_effects', 'invitation'],
  },
  conference: {
    essential: ['venue', 'sound', 'corporate_production'],
    recommended: ['catering', 'photography', 'anchor', 'live_streaming', 'transport', 'accommodation'],
    optional: ['invitation', 'hospitality'],
  },
  club: {
    essential: ['venue', 'catering', 'sound'],
    recommended: ['decor', 'photography', 'anchor', 'entertainment'],
    optional: ['special_effects', 'live_streaming'],
  },
  cultural: {
    essential: ['venue', 'sound', 'decor'],
    recommended: ['photography', 'anchor', 'catering', 'entertainment'],
    optional: ['live_streaming', 'transport'],
  },
  institutional: {
    essential: ['venue', 'sound', 'corporate_production'],
    recommended: ['photography', 'anchor', 'catering', 'transport'],
    optional: ['live_streaming', 'invitation'],
  },
  puja: {
    essential: ['venue', 'catering', 'ceremony', 'decor'],
    recommended: ['photography', 'sound'],
    optional: ['live_streaming'],
  },
  social: {
    essential: ['venue', 'catering'],
    recommended: ['decor', 'photography', 'sound', 'entertainment'],
    optional: ['anchor', 'cake', 'transport'],
  },
  anniversary: {
    essential: ['venue', 'catering'],
    recommended: ['decor', 'photography', 'cake'],
    optional: ['live_music'],
  },
  engagement: {
    essential: ['venue', 'decor'],
    recommended: ['catering', 'photography', 'makeup'],
    optional: ['cake', 'live_music'],
  },
  baby_shower: {
    essential: ['venue'],
    recommended: ['decor', 'catering', 'photography'],
    optional: ['cake', 'entertainment'],
  },
  child_ceremony: {
    essential: ['venue'],
    recommended: ['ceremony', 'catering', 'photography'],
    optional: ['decor', 'hospitality'],
  },
  housewarming: {
    essential: ['ceremony'],
    recommended: ['catering', 'decor'],
    optional: ['floristry', 'photography'],
  },
  private_party: {
    essential: ['venue', 'catering'],
    recommended: ['decor', 'entertainment'],
    optional: ['dj', 'cake', 'photography'],
  },
  graduation: {
    essential: ['venue', 'sound'],
    recommended: ['photography', 'anchor', 'event_staffing'],
    optional: ['live_streaming', 'catering'],
  },
  workshop: {
    essential: ['venue', 'sound'],
    recommended: ['corporate_production', 'hospitality'],
    optional: ['catering', 'live_streaming'],
  },
  exhibition: {
    essential: ['venue', 'corporate_production'],
    recommended: ['lighting', 'power', 'security', 'event_staffing'],
    optional: ['hospitality', 'cleaning'],
  },
  festival: {
    essential: ['venue', 'sound', 'power'],
    recommended: ['security', 'event_staffing', 'tent', 'cleaning'],
    optional: ['lighting', 'catering'],
  },
  concert: {
    essential: ['venue', 'sound', 'lighting'],
    recommended: ['live_music', 'security', 'power', 'event_staffing'],
    optional: ['live_streaming'],
  },
  sports: {
    essential: ['venue'],
    recommended: ['security', 'hospitality', 'sound'],
    optional: ['photography', 'live_streaming'],
  },
  adventure: {
    essential: ['event_planning', 'transport'],
    recommended: ['equipment_rental', 'hospitality'],
    optional: ['photography', 'accommodation'],
  },
  wellness: {
    essential: ['venue'],
    recommended: ['hospitality', 'equipment_rental'],
    optional: ['accommodation', 'catering'],
  },
  health_camp: {
    essential: ['venue'],
    recommended: ['hospitality', 'event_staffing', 'cleaning'],
    optional: ['power', 'tent'],
  },
  fundraiser: {
    essential: ['venue'],
    recommended: ['hospitality', 'anchor', 'sound'],
    optional: ['catering', 'invitation'],
  },
  pet_event: {
    essential: ['venue'],
    recommended: ['event_staffing', 'cleaning'],
    optional: ['photography', 'hospitality'],
  },
  esports: {
    essential: ['venue', 'corporate_production', 'power'],
    recommended: ['live_streaming', 'sound'],
    optional: ['event_staffing'],
  },
  virtual_event: {
    essential: ['live_streaming'],
    recommended: ['corporate_production', 'anchor'],
    optional: ['invitation'],
  },
  hybrid_event: {
    essential: ['venue', 'sound', 'live_streaming'],
    recommended: ['corporate_production', 'hospitality'],
    optional: ['catering'],
  },
  funeral: {
    essential: ['ceremony'],
    recommended: ['transport', 'floristry'],
    optional: ['hospitality', 'catering'],
  },
  memorial: {
    essential: ['venue'],
    recommended: ['ceremony', 'floristry', 'hospitality'],
    optional: ['catering', 'live_streaming'],
  },
  other: {
    essential: ['venue', 'catering'],
    recommended: ['photography', 'decor'],
    optional: [],
  },
};

export const CATEGORY_LABELS = {
  venue: 'Venue',
  catering: 'Catering',
  photography: 'Photography',
  decor: 'Decoration',
  makeup: 'Makeup',
  sound: 'Sound',
  ceremony: 'Religious ceremony officiant',
  corporate_production: 'Corporate production',
  transport: 'Transport',
  accommodation: 'Accommodation',
  hospitality: 'Hospitality',
  invitation: 'Invitations',
  anchor: 'Anchor / Host',
  entertainment: 'Entertainment',
  photo_booth: 'Photo booth',
  special_effects: 'Special effects',
  live_streaming: 'Live streaming',
  cake: 'Cake',
  event_planning: 'Event planning',
  ...Object.fromEntries(VENDOR_CATEGORIES.filter(category => !['photography', 'decor', 'makeup', 'venue', 'catering', 'sound', 'ceremony', 'corporate_production', 'transport', 'accommodation', 'hospitality', 'invitation', 'anchor', 'entertainment', 'photo_booth', 'special_effects', 'live_streaming', 'cake', 'event_planning'].includes(category.planKey)).map(category => [category.planKey, category.value])),
};

export const CATEGORIES = Object.keys(CATEGORY_LABELS);

// Anything a customer or the model might say, mapped to one category.
const CATEGORY_SYNONYMS = {
  venue: ['venue', 'venues', 'hall', 'banquet', 'banquet hall', 'lawn', 'marriage hall', 'वेन्यू', 'बैंक्वेट'],
  catering: ['catering', 'caterer', 'caterers', 'food', 'khana', 'कैटरिंग', 'कैटरर', 'खाना'],
  photography: ['photography', 'photographer', 'photographers', 'photo', 'photos', 'फोटोग्राफी', 'फोटोग्राफर'],
  decor: ['decor', 'decoration', 'decorations', 'decorator', 'decorators', 'sajawat', 'सजावट', 'डेकोरेशन'],
  makeup: ['makeup', 'make-up', 'make up', 'makeup artist', 'bridal makeup', 'mua', 'मेकअप'],
  sound: ['sound', 'sound system', 'audio', 'speakers', 'dj production', 'साउंड'],
  ceremony: ['ceremony', 'religious ceremony', 'officiant', 'purohit', 'pandit', 'priest', 'pastor', 'imam', 'nikah', 'granthi', 'monk', 'jain priest', 'interfaith officiant', 'pujari'],
  corporate_production: ['corporate production', 'conference production', 'av', 'audio visual', 'stage production', 'mice', 'exhibition'],
  transport: ['transport', 'transportation', 'cab', 'cabs', 'car', 'cars', 'shuttle', 'bus'],
  accommodation: ['accommodation', 'hotel', 'hotels', 'stay', 'rooms'],
  hospitality: ['hospitality', 'guest management'],
  invitation: ['invitation', 'invitations', 'invite', 'invites', 'invitation cards', 'wedding cards'],
  anchor: ['anchor', 'host', 'emcee', 'mc', 'एंकर'],
  entertainment: ['entertainment', 'magic show', 'magician', 'मनोरंजन', 'लाइव बैंड'],
  photo_booth: ['photo booth', 'photobooth', 'photo_booth'],
  special_effects: ['special effects', 'special_effects', 'fireworks', 'pyro', 'cold pyro'],
  live_streaming: ['live streaming', 'live stream', 'livestream', 'live_streaming'],
  cake: ['cake', 'cakes', 'bakery'],
  event_planning: ['event planning', 'event planner', 'event planners', 'wedding planner', 'planner', 'इवेंट प्लानर', 'वेडिंग प्लानर', 'प्लानर'],
};

// Keep the broader catalogue in discovery and Aura, with distinct service identities.
for (const category of VENDOR_CATEGORIES) {
  CATEGORY_SYNONYMS[category.planKey] = [...new Set([...(CATEGORY_SYNONYMS[category.planKey] || []), category.value.toLowerCase().replace(/&/g, ' '), ...category.aliases])];
}

const SYNONYM_LOOKUP = new Map();
for (const [category, words] of Object.entries(CATEGORY_SYNONYMS)) {
  for (const w of words) SYNONYM_LOOKUP.set(w, category);
  SYNONYM_LOOKUP.set(category, category);
}

/** Normalise any category word to a known category, or null (unknown ones are dropped). */
export function normalizeCategory(value) {
  if (!value || typeof value !== 'string') return null;
  const known = findVendorCategory(value);
  if (known) return known.planKey;
  const key = value.toLowerCase().trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  return SYNONYM_LOOKUP.get(key) || SYNONYM_LOOKUP.get(key.replace(/ /g, '_')) || null;
}

/** Categories whose name or a synonym literally appears in the text. */
export function categoriesMentioned(text) {
  if (!text) return [];
  const lower = ` ${text.toLowerCase().replace(/[^a-z0-9ऀ-෿\s-]/g, ' ').replace(/\s+/g, ' ')} `;
  const found = new Set();
  for (const [word, category] of SYNONYM_LOOKUP) {
    if (category === 'other_service') continue; // A generic word such as 'other' is not a service request.
    const needle = ` ${word.replace(/_/g, ' ')} `;
    if (lower.includes(needle)) found.add(category);
  }
  return [...found];
}

export function normalizeEventType(value) {
  if (!value || typeof value !== 'string') return null;
  return findEventType(value) || 'other';
}

export function templateFor(eventType) {
  return EVENT_PLAN_TEMPLATES[eventType] || EVENT_PLAN_TEMPLATES[EVENT_TYPE_PARENTS[eventType]] || EVENT_PLAN_TEMPLATES.other;
}

export function tierOf(eventType, category) {
  const t = templateFor(eventType);
  if (t.essential.includes(category)) return 'essential';
  if (t.recommended.includes(category)) return 'recommended';
  if (t.optional.includes(category)) return 'optional';
  return 'custom';
}

export const categoryLabel = (c) => CATEGORY_LABELS[c] || c;

const LAKH = 100000;

// Fixed list; the only values the budget-range chips may write.
export const BUDGET_RANGES = {
  wedding: [
    { id: 'w_5_10', label: '₹5–10 Lakh', min: 5 * LAKH, max: 10 * LAKH },
    { id: 'w_10_15', label: '₹10–15 Lakh', min: 10 * LAKH, max: 15 * LAKH },
    { id: 'w_15_20', label: '₹15–20 Lakh', min: 15 * LAKH, max: 20 * LAKH },
    { id: 'w_20_plus', label: '₹20 Lakh+', min: 20 * LAKH, max: null },
  ],
  other: [
    { id: 'o_under_50k', label: 'Under ₹50K', min: 0, max: 50000 },
    { id: 'o_50k_1l', label: '₹50K–1 Lakh', min: 50000, max: LAKH },
    { id: 'o_1_3l', label: '₹1–3 Lakh', min: LAKH, max: 3 * LAKH },
    { id: 'o_3l_plus', label: '₹3 Lakh+', min: 3 * LAKH, max: null },
  ],
};

export function budgetRangesFor(eventType) {
  return eventType === 'wedding' || EVENT_TYPE_PARENTS[eventType] === 'wedding' ? BUDGET_RANGES.wedding : BUDGET_RANGES.other;
}

export function findBudgetRange(id) {
  return [...BUDGET_RANGES.wedding, ...BUDGET_RANGES.other].find((r) => r.id === id) || null;
}

/** Label for a stored min/max pair, e.g. "₹10–15 Lakh". */
export function budgetRangeLabel(min, max) {
  if (min == null && max == null) return null;
  const match = [...BUDGET_RANGES.wedding, ...BUDGET_RANGES.other].find(
    (r) => r.min === (min ?? 0) && r.max === (max ?? null)
  );
  if (match) return match.label;
  const fmt = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  if (max == null) return `${fmt(min)}+`;
  return `${fmt(min ?? 0)}–${fmt(max)}`;
}
