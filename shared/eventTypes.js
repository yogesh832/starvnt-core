// Existing IDs remain valid for saved events. Aliases describe occasions, not services.
const establishedTypes = [
  ['wedding', 'Wedding', ['marriage', 'shaadi', 'shadi', 'biye', 'vivah', 'reception', 'sangeet', 'mehendi', 'शादी', 'विवाह', 'বিয়ে']],
  ['birthday', 'Birthday', ['bday', 'b day', 'janmdin', 'janamdin', 'जन्मदिन', 'জন্মদিন']],
  ['corporate', 'Corporate event', ['office', 'offsite', 'company', 'product launch', 'brand activation', 'dealer meet', 'team building', 'corporate retreat', 'कॉर्पोरेट']],
  ['conference', 'Conference / MICE', ['seminar', 'mice', 'summit', 'convention', 'conclave', 'symposium']],
  ['club', 'Club / community event', ['community event', 'community feast', 'club event', 'association', 'society', 'annual programme', 'annual program', 'club', 'community']],
  ['cultural', 'Cultural event', ['cultural programme', 'cultural program', 'performance', 'award ceremony', 'award']],
  ['institutional', 'Institutional event', ['school', 'college', 'university', 'institution', 'farewell', 'freshers', 'annual function', 'science exhibition', 'career fair']],
  ['puja', 'Puja / religious', ['pooja', 'havan', 'yagna', 'yajna', 'satyanarayan', 'kirtan', 'bhajan', 'religious ceremony', 'पूजा', 'পূজা', 'পুজো']],
  ['anniversary', 'Anniversary', ['saalgirah', 'सालगिरह']],
  ['social', 'Social gathering', ['reunion', 'gathering']],
];

const additionalTypes = [
  ['engagement', 'Engagement', ['ring ceremony', 'roka', 'sagai', 'marriage proposal']],
  ['baby_shower', 'Baby shower', ['godh bharai', 'godhbarai', 'shaad', 'gender reveal']],
  ['child_ceremony', 'Naming or childhood ceremony', ['naming ceremony', 'namkaran', 'naamkaran', 'annaprashan', 'annaprasan', 'rice ceremony', 'mundan', 'christening']],
  ['housewarming', 'Housewarming', ['house warming', 'griha pravesh', 'grihapravesh', 'griha pravesham', 'gruha pravesh']],
  ['private_party', 'Private party', ['house party', 'surprise party', 'retirement party', 'pool party', 'theme party', 'rooftop party', 'cocktail party', 'bachelor party', 'bachelorette party', 'game night']],
  ['graduation', 'Graduation / convocation', ['graduation ceremony', 'graduation party', 'graduation', 'convocation']],
  ['workshop', 'Workshop / training', ['workshop', 'training programme', 'training program', 'training session', 'masterclass']],
  ['exhibition', 'Exhibition / trade fair', ['exhibition', 'trade fair', 'trade show', 'expo', 'art show']],
  ['festival', 'Festival / mela', ['festival', 'mela', 'carnival', 'parade', 'procession', 'fairground', 'durga puja', 'diwali celebration', 'holi celebration', 'christmas celebration', 'eid celebration', 'navratri', 'garba night']],
  ['concert', 'Concert / live show', ['concert', 'music festival', 'live show', 'music show', 'comedy show', 'live concert', 'theatre show', 'theater show']],
  ['sports', 'Sports event / tournament', ['sports event', 'tournament', 'marathon', 'sports day', 'cycling race', 'cycling event', 'cricket match', 'football match', 'fitness competition']],
  ['adventure', 'Adventure event', ['adventure event', 'trekking event', 'camping event', 'outdoor adventure']],
  ['wellness', 'Wellness / fitness event', ['wellness event', 'wellness retreat', 'yoga event', 'yoga retreat', 'fitness event', 'meditation retreat', 'zumba event']],
  ['health_camp', 'Health camp', ['medical camp', 'blood donation camp', 'blood drive', 'health screening camp']],
  ['fundraiser', 'Fundraiser / charity event', ['fundraiser', 'fundraising event', 'charity event', 'charity gala', 'benefit dinner']],
  ['pet_event', 'Pet event', ['pet event', 'pet show', 'dog show', 'pet adoption drive', 'animal adoption event']],
  ['esports', 'Esports / gaming event', ['esports', 'e sports', 'gaming event', 'gaming tournament']],
  ['virtual_event', 'Virtual event', ['webinar', 'online event', 'metaverse event']],
  ['hybrid_event', 'Hybrid event', ['hybrid conference', 'hybrid meeting', 'hybrid summit']],
  ['funeral', 'Funeral / last rites', ['funeral', 'last rites', 'cremation', 'burial', 'antim sanskar', 'asthi visarjan']],
  ['memorial', 'Memorial / remembrance', ['memorial', 'remembrance ceremony', 'celebration of life', 'condolence meeting', 'prayer meeting', 'shraddha', 'pind daan']],
];

const definitions = [...establishedTypes, ...additionalTypes, ['other', 'Event', []]];
export const EVENT_TYPES = definitions.map(([id]) => id);
export const EVENT_TYPE_LABELS = Object.fromEntries(definitions.map(([id, label]) => [id, label]));

function normalize(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

const names = definitions.flatMap(([id, label, aliases], index) => {
  // A specific occasion takes priority over a broad type named in the same phrase.
  const priority = index >= establishedTypes.length && id !== 'other' ? 1 : 0;
  return [id, label, ...aliases]
    .filter(name => id !== 'other' || name === id)
    .map(name => {
      const phrase = normalize(name);
      return { id, phrase, length: phrase.split(' ').length, priority };
    });
});

export function findEventType(value, { exact = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const phrase = normalize(value);
  const direct = names.find(name => name.phrase === phrase);
  if (direct || exact) return direct?.id || null;
  const text = ` ${phrase} `;
  const matches = names.filter(name => name.id !== 'other' && text.includes(` ${name.phrase} `));
  matches.sort((a, b) => b.length - a.length || b.priority - a.priority);
  return matches[0]?.id || null;
}
