export const PARTNER_OFFER = Object.freeze({
  code: 'AURA6MONTHS', name: 'AURA+ Founding Partner offer', durationMonths: 6,
  autoRenewsToPaid: false,
  endsAt: '2027-05-31T18:30:00.000Z', // exclusive: 1 June 2027, 00:00 IST
  validityLabel: 'Promo Code Validity: Until May 31, 2027 (Maximum Validity)',
  notice: 'Redeem AURA6MONTHS for up to six months of complimentary AURA+ access, ending no later than May 31, 2027. No payment method or automatic paid renewal.',
});
export const PARTNER_OFFER_NOTICE_VERSION = '2026-11-27.offer2';
export function addCalendarMonths(date, months) {
  const start = new Date(date);
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end;
}
export function partnerOfferExpiry(start) {
  return new Date(Math.min(+addCalendarMonths(start, PARTNER_OFFER.durationMonths), +new Date(PARTNER_OFFER.endsAt)));
}
export function validatePartnerPromo(value, now = new Date()) {
  if (typeof value !== 'string' || value.length > 60) throw Object.assign(new Error('Enter a valid promotion code.'), { statusCode: 400, code: 'INVALID_PROMO_CODE' });
  const code = value.trim().toUpperCase();
  if (['AURA2025', 'FOUNDER2025'].includes(code)) return { recognized: false, code, status: 'EXPIRED', message: 'This campaign code is expired.' };
  if (code !== PARTNER_OFFER.code) return { recognized: false, code, status: 'UNRECOGNIZED', message: 'This code is not configured for the Partner program.' };
  if (+now >= +new Date(PARTNER_OFFER.endsAt)) return { recognized: false, code, status: 'EXPIRED', message: 'This promo code expired on May 31, 2027.' };
  return { recognized: true, ...PARTNER_OFFER, status: 'AVAILABLE', noticeVersion: PARTNER_OFFER_NOTICE_VERSION };
}
