import { EVENT_TYPE_LABELS } from '../../../shared/eventTypes.js';
import { VENDOR_CATEGORIES } from './vendorCategories.js';
import vendorKnowledge from './auraVendorKnowledge.json' with { type: 'json' };

const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const genericWords = new Set([
  'a', 'an', 'and', 'for', 'i', 'in', 'my', 'of', 'the', 'to', 'we', 'with',
  'company', 'companies', 'event', 'events', 'need', 'organiser', 'organisers',
  'planner', 'planners', 'provider', 'providers', 'rental', 'rentals', 'service', 'services',
  'specialist', 'specialists', 'supplier', 'suppliers', 'team', 'teams', 'vendor', 'vendors',
]);

function terms(text) {
  return new Set(normalize(text).split(' ').filter(word => word.length > 1 && !genericWords.has(word))
    .map(word => word.length > 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word));
}

const groups = Object.entries(vendorKnowledge).map(([name, specialties]) => ({
  name,
  phrase: normalize(name),
  terms: terms(name),
  specialties: specialties.map(name => ({ name, phrase: normalize(name), terms: terms(name) })),
}));

const eventTypeList = Object.entries(EVENT_TYPE_LABELS).map(([id, label]) => `${id} (${label})`).join(', ');
const groupList = groups.map(group => group.name).join(' | ');
const planCategories = VENDOR_CATEGORIES.map(category => category.planKey).join(', ');

export function relevantVendorSpecialties(message, occasion = '') {
  const query = ` ${normalize(message)} `;
  const explicitGroups = groups.filter(group => query.includes(` ${group.phrase} `));
  if (explicitGroups.length) {
    return Object.fromEntries(explicitGroups.map(group => [group.name, group.specialties.map(specialty => specialty.name)]));
  }

  const words = terms(message);
  const occasionWords = terms(occasion);
  const matches = groups.map(group => {
    const groupMatch = [...group.terms].filter(word => occasionWords.has(word)).length;
    const ranked = group.specialties.map(specialty => {
      const overlap = [...specialty.terms].filter(word => words.has(word)).length;
      const exact = query.includes(` ${specialty.phrase} `);
      const score = exact ? 100 + specialty.terms.size
        : overlap ? 10 * overlap / specialty.terms.size + overlap
        : groupMatch * 0.5 + ([...specialty.terms].some(word => occasionWords.has(word)) ? 1 : 0);
      return { name: specialty.name, score };
    }).filter(specialty => specialty.score > 0).sort((a, b) => b.score - a.score);
    return { name: group.name, ranked, score: ranked[0]?.score || 0 };
  }).filter(group => group.score > 0).sort((a, b) => b.score - a.score);
  return Object.fromEntries(matches.slice(0, 5).map(group => [group.name, group.ranked.slice(0, 8).map(specialty => specialty.name)]));
}

export function auraEventKnowledge(message, occasion) {
  const specialties = relevantVendorSpecialties(message, occasion);
  return [
    `Event type IDs and labels: ${eventTypeList}.`,
    `Vendor specialty groups: ${groupList}.`,
    `Customer plan category IDs: ${planCategories}.`,
    Object.keys(specialties).length ? `Relevant vendor specialties: ${JSON.stringify(specialties)}.` : '',
    'This is planning reference data. Use the specialty names to discuss services and preserve any stated specialty in the brief. Use saved profile, catalogue and availability evidence for actual vendor claims. Never present a specialty as an available vendor or imply you can handle event ticket sales or attendee-ticket scanning.',
  ].filter(Boolean).join('\n');
}
