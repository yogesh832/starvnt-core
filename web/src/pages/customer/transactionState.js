const amount = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
export function offerTerms(quote) {
  const total = amount(quote.totalAmount ?? quote.pricingBreakdown?.totalAmount);
  const advance = amount(quote.advanceAmount);
  const percent = amount(quote.advancePercentage);
  return { total, advance, percent, balance: total != null && advance != null ? Math.max(0, total - advance) : null };
}
export function offersForEvent(data, eventId) {
  const quotes = (data?.quotes || []).filter(row => String(row.eventId) === String(eventId));
  const quoted = new Set(quotes.map(row => String(row.opportunityId)));
  return { quotes, requests: (data?.opportunities || []).filter(row => String(row.customerEvent) === String(eventId) && !quoted.has(String(row._id || row.id))) };
}
export function offerBlockReason(quote, event, now = Date.now()) {
  if (String(quote.eventId) !== String(event.id)) return 'This offer is not linked to this event.';
  if (event.status !== 'planning') return 'Open a confirmed event plan before accepting an offer.';
  if (quote.eventDate !== event.eventDate) return 'The event date has changed. Ask for an updated offer.';
  if (quote.validUntil && new Date(quote.validUntil).getTime() <= now) return 'This offer has expired. Ask for an updated offer.';
  return null;
}
export function reservationPayment(payments, reservationId) {
  const rows = payments.filter(row => row.reservationId === reservationId);
  // A newer failed attempt must never hide an earlier verified or in-flight payment.
  return rows.find(row => row.status === 'verified') || rows.find(row => ['processing', 'paid'].includes(row.status)) || rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] || null;
}
export function reservationCanPay(reservation, payment, configured, now = Date.now()) {
  return Boolean(configured && reservation.status === 'pending_payment' && new Date(reservation.expiresAt).getTime() > now && !['processing', 'paid', 'verified'].includes(payment?.status));
}
export function bookingLabel(booking) {
  if (booking.source && booking.source !== 'STARVNT') return ['Vendor-reported external arrangement', 'bg-gray-100 text-muted'];
  return ({ confirmed: ['Confirmed by STARVNT', 'bg-emerald-50 text-emerald-700'], pending: ['Under review', 'bg-amber-50 text-amber-700'], cancelled: ['Cancelled', 'bg-gray-100 text-muted'] })[booking.status] || ['Status unavailable', 'bg-gray-100 text-muted'];
}
export function bookingStatusGuide(booking) {
  if (booking.source && booking.source !== 'STARVNT') return 'Recorded directly by the vendor outside STARVNT online checkout.';
  if (booking.status === 'cancelled') return 'This booking was cancelled. No further payment or action is needed.';
  if (booking.executionStatus === 'SERVICE_STARTED') return 'Vendor has started the service. You will be asked to review completion evidence once finished.';
  if (booking.executionStatus === 'COMPLETION_SUBMITTED') return 'Vendor uploaded completion evidence. Review and acknowledge the service below to proceed.';
  if (booking.executionStatus === 'COMPLETION_VERIFIED') return booking.balanceAmount > 0 ? 'Service completion verified. Pay the remaining balance to close this booking.' : 'Service completed and verified. All payments are settled.';
  if (booking.status === 'pending') return booking.underReviewReason ? `Under review: ${booking.underReviewReason}. Our team is verifying details before confirming.` : 'Payment recorded — STARVNT is verifying schedule/booking details before confirming.';
  if (booking.status === 'confirmed') return 'Advance verified and vendor booked. Track service check-in, work start, and evidence here.';
  return 'Booking status is being updated.';
}
export function quoteStatusGuide(status, isAccepted) {
  if (isAccepted) return 'Offer accepted — complete the 48-hour advance payment on Bookings & Payments to confirm.';
  const s = String(status || '').toUpperCase();
  if (s === 'SUBMITTED') return 'Vendor sent this offer. Accept it, send a counter quote, or ask for changes.';
  if (s === 'NEW' || s === 'VIEWED') return 'Enquiry sent — waiting for the vendor to review your event and send a price quote.';
  if (s === 'REJECTED' || s === 'DECLINED') return 'This offer was declined. You can explore other vendors for this service.';
  if (s === 'EXPIRED') return 'This quote expired. Ask the vendor for an updated quote or pick another option.';
  return 'Quote status updated.';
}
export const proposalLink = (eventId, proposalId) => `/customer/proposals?event=${encodeURIComponent(eventId)}${proposalId ? `&proposal=${encodeURIComponent(proposalId)}` : ''}`;
