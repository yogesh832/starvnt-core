import { categoryLabel, tierOf, templateFor, budgetRangeLabel } from './planCatalog.js';
import { HANDLED_STATUSES, progressOf } from './understanding.js';

/**
 * Event summary, journey steps and attention list (Blueprint §5).
 * Pure functions over stored rows: nothing here is invented or assumed.
 */

/**
 * @param stats Map category → { optionCount, lowestPrice, lowestIsDemo } from the catalogue
 * @param bookings rows with { category, amount, vendorName } (none until bookings exist)
 */
export function computeEventSummary(event, requirements, stats = new Map(), bookings = []) {
  const bookedByCat = new Map(bookings.map((b) => [b.category, b]));
  const items = requirements.map((r) => {
    const handled = r.source !== 'aura_inferred' && HANDLED_STATUSES.includes(r.status);
    const s = stats.get(r.category) || { optionCount: 0, lowestPrice: null, lowestIsDemo: false };
    const booked = bookedByCat.get(r.category);
    return {
      category: r.category,
      label: categoryLabel(r.category),
      tier: tierOf(event.eventType, r.category),
      status: r.status,
      source: r.source,
      providedValue: r.providedValue || null,
      selected: Boolean(r.selectedOptionId),
      selectedOption: r.selectedOptionId ? r.selectedOption : null,
      optionCount: s.optionCount,
      // Only for things still to arrange; "lowest listed option", never a quote.
      estimatedCost: handled ? null : s.lowestPrice,
      estimateIsDemo: handled ? false : Boolean(s.lowestIsDemo && s.lowestPrice != null),
      bookedCost: booked?.amount ?? null,
      vendorName: booked?.vendorName ?? null,
    };
  });

  // What the customer is actually planning to arrange: essentials + anything they asked for.
  const inScope = items.filter((i) => i.tier === 'essential' || i.status === 'pending');
  const committedCost = items.reduce((sum, i) => sum + (i.bookedCost || 0), 0);
  const estimatedCost = inScope.reduce((sum, i) => sum + (i.estimatedCost || 0), 0);
  const withoutEstimate = inScope.filter((i) => (i.source === 'aura_inferred' || !HANDLED_STATUSES.includes(i.status)) && i.estimatedCost == null).map((i) => i.label);
  const target = event.budget ?? event.budgetMax ?? null;

  return {
    items,
    ...progressOf(event, requirements),
    budget: {
      target,
      isRange: event.budget == null && (event.budgetMin != null || event.budgetMax != null),
      rangeLabel: event.budget == null ? budgetRangeLabel(event.budgetMin, event.budgetMax) : null,
      committedCost,
      estimatedCost,
      remaining: target == null ? null : target - committedCost - estimatedCost,
      servicesWithoutEstimate: withoutEstimate,
      estimateUsesDemoData: inScope.some((i) => i.estimateIsDemo),
    },
  };
}

const STEP_LABELS = [
  ['planning', 'Planning'],
  ['vendors', 'Vendors'],
  ['booking', 'Booking'],
  ['payment', 'Payment'],
  ['execution', 'Execution'],
  ['completed', 'Completed'],
];
const AT_LEAST_BOOKED = ['booked', 'in_progress', 'completed'];

/** Journey tracker, derived only from state, bookings, payments, and execution. */
export function eventSteps(event, requirements, payments = [], bookings = [], coreBookings = []) {
  const essentials = templateFor(event.eventType).essential;
  const byCat = new Map(requirements.map((r) => [r.category, r]));
  const essentialsDecided = essentials.every((c) => {
    const r = byCat.get(c);
    return r && r.source !== 'aura_inferred' && (HANDLED_STATUSES.includes(r.status) || r.selectedOptionId);
  });

  const activeCore = coreBookings.filter((cb) => cb.bookingStatus === 'CONFIRMED');
  const hasBooking =
    AT_LEAST_BOOKED.includes(event.status) ||
    bookings.some((b) => ['confirmed', 'completed'].includes(b.status)) ||
    activeCore.length > 0;
  const hasPaidBooking =
    (bookings.some((b) => b.status === 'confirmed') && payments.some((p) => p.status === 'verified' && Number(p.amount) > 0)) ||
    activeCore.some((cb) => cb.paymentStatus === 'PAYMENT_VERIFIED');

  const executedCore = activeCore.filter((cb) => ['COMPLETION_SUBMITTED', 'COMPLETION_VERIFIED'].includes(cb.executionStatus));
  const verifiedCore = activeCore.filter((cb) => cb.executionStatus === 'COMPLETION_VERIFIED');
  const inProgressCore = activeCore.filter((cb) => ['SERVICE_SCHEDULED', 'CHECKED_IN', 'SERVICE_STARTED'].includes(cb.executionStatus));
  const allExecuted = activeCore.length > 0 && executedCore.length === activeCore.length;
  const allVerified = activeCore.length > 0 && verifiedCore.length === activeCore.length;

  const done = {
    planning: event.status !== 'draft',
    vendors: (event.status !== 'draft' && essentialsDecided) || hasBooking,
    booking: hasBooking,
    payment: hasPaidBooking,
    execution: event.status === 'completed' || allExecuted,
    completed: event.status === 'completed' || allVerified,
  };
  const details = {
    execution:
      executedCore.length > 0
        ? `${executedCore.length}/${activeCore.length} done`
        : inProgressCore.length > 0
          ? `${inProgressCore.length} active`
          : null,
  };
  let currentFound = false;
  return STEP_LABELS.map(([key, label]) => {
    let state = done[key] ? 'done' : 'upcoming';
    if (!done[key] && !currentFound && event.status !== 'cancelled') {
      state = 'current';
      currentFound = true;
    }
    return { key, label, state, ...(details[key] ? { detail: details[key] } : {}) };
  });
}

/**
 * Attention items built only from real rows. Quotes, reservations and
 * payments join this list when those phases exist.
 */
export function attentionFor(event, { draftQuotes = 0, awaitingPayment = 0, failedPayments = 0 } = {}) {
  const items = [];
  if (awaitingPayment > 0) {
    items.push({
      type: 'reservation_awaiting_payment',
      eventId: String(event._id),
      title: `${awaitingPayment} reservation${awaitingPayment > 1 ? 's' : ''} awaiting payment`,
      detail: 'Holds last 48 hours. Pay to request confirmation.',
    });
  }
  if (failedPayments > 0) {
    items.push({
      type: 'payment_failed',
      eventId: String(event._id),
      title: 'A payment failed',
      detail: 'You can try again while the hold is active.',
    });
  }
  if (draftQuotes > 0) {
    items.push({
      type: 'quote_awaiting_decision',
      eventId: String(event._id),
      title: 'Review your quote',
      detail: `A quote for ${event.title || 'your event'} is waiting for your decision`,
    });
  }
  if (event.status === 'draft') {
    items.push({
      type: 'draft_to_confirm',
      eventId: String(event._id),
      title: 'Confirm your event details',
      detail: `${event.title || 'Your event'} is still a draft`,
    });
  }
  return items;
}
