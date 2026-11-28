/**
 * High-confidence direct-message screening. The catalogue is deliberately
 * conservative: only whole, ordinary message shapes are allowed locally.
 * Anything unknown, multilingual, disguised or context-dependent goes to the
 * private AI safety reviewer. No Aura assistant route is involved.
 */

const safePhrases = [
  // Greetings and simple acknowledgements.
  'hi', 'hello', 'hey', 'good morning', 'good afternoon', 'good evening',
  'namaste', 'namaskar', 'thanks', 'thank you', 'many thanks', 'thank you so much',
  'ok', 'okay', 'alright', 'fine', 'sure', 'yes', 'no', 'done', 'got it', 'noted',
  'sounds good', 'looks good', 'that works', 'i understand', 'understood',
  'please continue', 'we can continue', 'let us continue', 'let’s continue',
  'i will check and reply here', 'please reply here', 'i have a question',
  'may i ask a question', 'can we discuss the event here',
  'please share more details', 'could you share more details',
  'i will share the details here', 'i can share the details here',
  'नमस्ते', 'धन्यवाद', 'ठीक है', 'हाँ', 'नहीं',
  'হ্যালো', 'নমস্কার', 'ধন্যবাদ', 'ঠিক আছে', 'হ্যাঁ', 'না',
  'வணக்கம்', 'நன்றி', 'சரி',

  // Event scope, timing and preferences.
  'we are planning an event', 'i am planning an event',
  'this is a wedding', 'this is a reception', 'this is a birthday party',
  'this is an anniversary', 'this is an engagement',
  'this is a corporate event', 'this is a conference',
  'this is a seminar', 'this is a private party',
  'what kind of event is this', 'which event are we discussing',
  'this is a daytime event', 'this is an evening event',
  'the event is indoors', 'the event is outdoors',
  'is the event indoors', 'is the event outdoors',
  'what is the event date', 'which date is the event', 'when is the event',
  'what time does the event start', 'what time does the event end',
  'is this a one day event', 'is this a multi day event',
  'this is a one day event', 'this is a two day event',
  'which city is the event in', 'where is the event happening',
  'what is the event city', 'is the venue confirmed',
  'has the venue been chosen', 'the venue is not final yet',
  'we are still choosing a venue', 'we have not chosen a venue yet',
  'is there parking at the venue', 'does the venue have parking',
  'is the venue accessible', 'does the venue have step free access',
  'how many guests are expected', 'what is the guest count',
  'approximately how many guests', 'guest count is not final yet',
  'we have not finalized the guest count',
  'will there be children at the event', 'there will be children',
  'this is an adults only event', 'do you have a preferred theme',
  'what theme do you prefer', 'we prefer a modern style',
  'we prefer a traditional style', 'we prefer a simple style',
  'what colors do you prefer', 'do you have preferred colors',
  'do you have any accessibility requirements',
  'are there accessibility needs',
  'there are no special accessibility requirements',
  'we will share accessibility needs here',

  // Service details and platform-only communication.
  'which service are we discussing', 'what service do you need',
  'we need photography', 'we need videography', 'we need catering',
  'we need decoration', 'we need decor', 'we need music',
  'we need sound', 'we need lighting', 'we need makeup',
  'we need a venue', 'we need event planning',
  'is photography included', 'is videography included',
  'is decor included', 'is catering included',
  'please share the service brief', 'could you share the service requirements',
  'we will share the service brief here',
  'do you have reference photos', 'can you share reference images here',
  'i will upload reference photos here',
  'do you have a preferred menu', 'what menu do you prefer',
  'we prefer a vegetarian menu', 'we prefer a non vegetarian menu',
  'are there dietary restrictions',
  'do any guests have dietary requirements',
  'please share the dietary requirements here',
  'where can i see the quote', 'where is the quotation',
  'can i review the quote here', 'the quote is in the starvnt app',
  'where can i see the booking', 'is the booking visible in starvnt',
  'the booking details are in starvnt',
  'confirmed itemized package',
  'where can i see the payment status',
  'can i see payment status in starvnt',
  'please use starvnt checkout',
  'please pay through starvnt checkout',
  'payment should be completed through starvnt checkout',
  'let us keep this conversation on starvnt',
  'please continue here in starvnt',
  'please upload the document here',
  'i will upload the document here',
  'i can see the update in the app',
  'please check the update in the app',
];

const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase('en')
  .replace(/[’']/g, '')
  .replace(/[\p{P}\p{S}]+/gu, ' ')
  .replace(/\s+/g, ' ').trim();
const safeSet = new Set(safePhrases.map(normalize));

// Variables are tightly bounded. An arbitrary number, URL, or free-form city
// never receives a local allow decision just because it resembles a template.
const safeShapes = [
  /^(?:we expect|there will be|guest count is|approximately) \d{1,4} (?:guests|people|attendees)$/i,
  /^(?:the event is in|it is in) (?:kolkata|howrah|mumbai|delhi|bengaluru|hyderabad|chennai|pune|jaipur|lucknow|kapkote)$/i,
  /^(?:the event date is|the event day is|it is on) \d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{4}$/i,
  /^(?:the event date is|the event day is|it is on) \d{1,2} \d{1,2} \d{4}$/i,
  /^(?:the event starts at|the event ends at|it starts at|it ends at) \d{1,2}(?::\d{2})? (?:am|pm)$/i,
  /^(?:our theme is|the theme is) (?:classic|modern|traditional|minimal|floral|royal|rustic|bohemian)$/i,
];

// A definite destination or explicit off-platform invitation can be rejected
// without a model. The warning is generic and never echoes the identifier.
const contactBlocks = [
  /\b[a-z0-9._%+-]{2,}@[a-z0-9.-]+\.[a-z]{2,}\b/i,
  /\b(?:https?:\/\/)?(?:wa\.me|t\.me|telegram\.me|api\.whatsapp\.com|instagram\.com|facebook\.com\/messages)\//i,
  /\b(?:mailto:|tel:|sms:)[^\s]+/i,
  /\b(?:call|text|sms|mobile|phone|contact|number|whatsapp)\b.{0,25}(?:\d[\s().-]*){10}(?!\d)/i,
  /\b(?:whatsapp|telegram|signal|instagram|facebook)\b.{0,35}\b(?:me|us|there|instead|directly|on|at|dm|message|chat)\b/i,
  /\b(?:call|text|sms|ring|phone|message)\b.{0,30}\b(?:me|us|my|this)\b.{0,15}\b(?:number|mobile|phone)\b/i,
  /\b(?:my|our)\s+(?:phone|mobile|contact)\s+(?:number|no\.?|is)\b/i,
  /\b(?:talk|chat|message|contact|connect)\b.{0,35}\b(?:outside|off platform|off app)\b/i,
  /\b(?:let'?s|we can|please)\s+(?:move|take|continue)\s+(?:this|our|the)?\s*(?:chat|conversation|discussion)\s+(?:outside|off)\b/i,
];
const paymentBlocks = [
  /\b(?:upi:\/\/pay|paytm\.me\/|paypal\.me\/)[^\s]*/i,
  /\b(?:upi|vpa)\s*(?:(?:id|address)\s*)?(?:is|:)?\s*[a-z0-9._-]{2,}@[a-z]{3,}\b/i,
  /\b(?:bank\s+)?(?:account|a\/c)\s*(?:number|no\.?|is|:)?\s*\d{8,18}\b/i,
  /\b[A-Z]{4}0[A-Z0-9]{6}\b/i,
  /\b(?:pay|send|transfer|deposit)\b.{0,35}\b(?:my|our|me|us)\b.{0,20}\b(?:upi|bank|wallet|account|cash|qr)\b/i,
  /\b(?:pay|send|transfer|deposit)\b.{0,35}\b(?:directly|outside starvnt|off platform|privately)\b/i,
  /\b(?:direct cash|pay by cash|pay by bank transfer|send (?:my|our) upi id|scan (?:my|this) qr)\b/i,
  /\b(?:avoid|skip|bypass)\b.{0,20}\b(?:starvnt|platform|checkout)\b.{0,20}\b(?:fee|payment|checkout)\b/i,
];

// A marker here means AI review, not automatic rejection. This catches coded,
// translated and split identifiers while preserving benign discussion.
const reviewMarkers = [
  /@|https?:|www\.|\b(?:email|e-mail|gmail|phone|mobile|number|contact|whatsapp|telegram|signal|instagram|facebook|dm|outside|offline|off platform|personal|separately|privately|directly|upi|vpa|ifsc|bank|account|card|cash|wallet|qr|transfer|deposit|advance|refund|payment link)\b/i,
  /(?:\+\s*\d{1,3}[\s().-]*)?(?:\d[\s().-]*){10,}/u,
  /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ek|do|teen|char|paanch|che|saat|aath|nau)(?:[\s,.-]+(?:zero|one|two|three|four|five|six|seven|eight|nine|ek|do|teen|char|paanch|che|saat|aath|nau)){2,}\b/i,
  /(?:फोन|मोबाइल|नंबर|व्हाट्सएप|ईमेल|बैंक|खाता|भुगतान|पैसे|ফোন|মোবাইল|নম্বর|হোয়াটসঅ্যাপ|ইমেইল|ব্যাঙ্ক|টাকা|தொலைபேசி|வாட்ஸ்அப்|மின்னஞ்சல்|வங்கி|பணம்)/u,
  /\b(?:w[\s._-]*h[\s._-]*a[\s._-]*t[\s._-]*s[\s._-]*a[\s._-]*p[\s._-]*p|u[\s._-]*p[\s._-]*i)\b/i,
];

export const CHAT_SAFETY_KNOWLEDGE_SIZE = safeSet.size + safeShapes.length + contactBlocks.length + paymentBlocks.length;

/** No persistence or external calls. Call on every candidate before delivery. */
export function classifyDirectMessage(candidate, history = []) {
  const text = String(candidate || '').normalize('NFKC').trim();
  if (!text || text.length > 2000) return { decision: 'REVIEW' };
  // Negated mentions and topic separation need semantic review, not a regex block.
  if (/\b(?:not|never|don't|do not|avoid|without|no|can't|cannot)\b.{0,50}\b(?:contact|phone|mobile|whatsapp|email|bank|cash|upi|outside|separately|directly)\b/i.test(text)) return { decision: 'REVIEW' };
  if (contactBlocks.some(pattern => pattern.test(text))) return { decision: 'BLOCK', category: 'CONTACT_DETAILS' };
  if (paymentBlocks.some(pattern => pattern.test(text))) return { decision: 'BLOCK', category: 'PAYMENT_DETAILS' };
  const recent = history.slice(-3).map(m => String(m.text || m.body || '')).join(' ');
  if (reviewMarkers.some(pattern => pattern.test(text) || pattern.test(recent))) return { decision: 'REVIEW' };
  const clean = normalize(text);
  return safeSet.has(clean) || safeShapes.some(pattern => pattern.test(clean))
    ? { decision: 'ALLOW', category: 'NONE' } : { decision: 'REVIEW' };
}
