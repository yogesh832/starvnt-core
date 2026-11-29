import { EVENT_TYPE_GROUPS } from '../../../../shared/eventTypes.js';

export function asksForEventCatalog(message) {
  return /\b(?:what|which)\s+(?:(?:kinds?|types?|sorts?)\s+of\s+)?events?\s+(?:(?:do|can|could|does|will)\s+)?(?:you|aura|starvnt)\s+(?:help\s+(?:me\s+)?(?:to\s+)?(?:plan|organize|organise)(?:\s+with)?|plan|support|organize|organise|handle|cover|do)\b|\b(?:show|list|tell)\s+(?:me\s+)?(?:all\s+)?(?:the\s+)?(?:supported\s+|available\s+)?event\s+types\b|\b(?:what|which)\s+events?\s+(?:can|could)\s+i\s+plan\b|कौन[\s-]*से\s+इवेंट.*प्लान|কী\s+কী\s+(?:অনুষ্ঠান|ইভেন্ট).*(?:পরিকল্পনা|প্ল্যান)|\bkaun\s+se\s+events?.*plan\b/iu.test(message);
}

const wording = {
  en: ['We can help plan any kind of event, including the options below. If yours isn’t listed, tell me about it.', 'Which event would you like to plan?', 'Something else', "I'm planning "],
  hi: ['हम हर तरह के इवेंट की प्लानिंग में मदद कर सकते हैं। अगर आपका इवेंट नीचे नहीं है, तो मुझे उसके बारे में बताइए।', 'आप कौन-सा इवेंट प्लान करना चाहेंगे?', 'कुछ और', 'मेरा इवेंट: '],
  hinglish: ['Hum har tarah ke event ki planning mein madad kar sakte hain. Agar aapka event neeche nahi hai, toh mujhe uske baare mein bataiye.', 'Aap kaunsa event plan karna chahenge?', 'Kuch aur', 'Mera event: '],
  bn: ['আমরা সব ধরনের অনুষ্ঠানের পরিকল্পনায় সাহায্য করতে পারি। আপনার অনুষ্ঠানটি তালিকায় না থাকলে আমাকে বলুন।', 'কোন অনুষ্ঠানটির পরিকল্পনা করতে চান?', 'অন্য কিছু', 'আমার অনুষ্ঠান: '],
};

export function eventCatalogAnswer(language) {
  const [intro, question, otherLabel, prefill] = wording[language] || wording.en;
  const options = EVENT_TYPE_GROUPS.flatMap(group => group.options.map(({ id, label }) => ({ id, label, message: label })));
  options.push({ id: 'other', label: otherLabel, prefill });
  return {
    reply: `${intro} ${question}`,
    nextQuestion: { topic: 'event.catalog', question, options, language },
  };
}
