import mongoose from 'mongoose';
import { recordLifecycleThreadAtomically } from './lifecycleThread.js';
import crypto from 'node:crypto';
import * as circleRepo from '../repositories/circle.repo.js';
import * as commerceRepo from '../repositories/commerce.repo.js';
import * as reqRepo from '../repositories/requirements.repo.js';
import * as eventsRepo from '../repositories/events.repo.js';
import { assertChatContactPolicy } from '../../common/chatContactPolicy.js';
import * as auraRepo from '../repositories/aura.repo.js';
import * as catalog from './catalog.service.js';
import { VendorMessageThread } from '../../external/models/VendorMessageThread.js';
import { Opportunity } from '../../external/models/Opportunity.js';
import { ExternalUser } from '../../external/models/ExternalUser.js';
import { EventMessage, CustomerEvent } from '../models/index.js';
import { notifyVendor, notifyCustomer } from '../../notifications/notification.service.js';
import { getOwnedEventOr404 } from './events.service.js';
import { serializeEvent } from './understanding.js';
import { categoryLabel } from './planCatalog.js';
import { badRequest, notFound } from '../utils/http.js';
import { ownedCustomerThread, readCustomerThread, postCustomerThreadMessage } from './threadMessages.service.js';

/**
 * Event Circle (messages per context) and Updates (notifications).
 */

const serializeMessage = (m) => ({
  id: String(m._id),
  senderType: m.senderType,
  senderName: m.senderType === 'customer' ? 'You' : m.senderName || (m.senderType === 'team' ? 'STARVNT team' : 'STARVNT'),
  body: m.body,
  createdAt: m.createdAt,
  bookingId: m.booking ? String(m.booking) : null,
  requirementId: m.requirement ? String(m.requirement) : null,
});

export async function recordLifecycleEventMessage({
  vendorId,
  customerId,
  eventId,
  bookingId,
  quoteId,
  opportunityId,
  sender = 'SYSTEM',
  senderName = 'STARVNT Core',
  text,
  title,
  type = 'message',
  metadata = null,
  serviceName = '',
  strict = false,
}) {
  if (!vendorId || !text) return null;
  const guarded = promise => strict ? promise : promise.catch(() => null);

  const now = new Date();
  const logicalKey = `lifecycle:${crypto.createHash('sha256').update(JSON.stringify({ vendorId, customerId, eventId, bookingId, quoteId, opportunityId, sender, type, text, metadata })).digest('hex')}`;

  const contextFilter = bookingId ? { booking: bookingId }
    : opportunityId ? { opportunity: opportunityId }
    : quoteId ? { quote: quoteId }
    : eventId ? { customerEvent: eventId } : null;
  const threadFilter = {
    vendor: vendorId, ...(customerId ? { customer: customerId } : {}), ...contextFilter,
  };
  let thread = null;
  if (contextFilter && strict) {
    const rows = await VendorMessageThread.find(threadFilter).limit(2);
    if (rows.length > 1) throw new Error('LIFECYCLE_CONTEXT_AMBIGUOUS');
    thread = rows[0] || null;
  } else if (contextFilter) thread = await VendorMessageThread.findOne(threadFilter);

  if (!thread && customerId && contextFilter) {
    const cust = await guarded(ExternalUser.findById(customerId).lean());
    if (strict && !cust) throw new Error('LIFECYCLE_CUSTOMER_UNAVAILABLE');
    const event = eventId ? await guarded(CustomerEvent.findById(eventId).lean()) : null;
    const clientName = cust?.fullName || cust?.name || event?.contactName || 'Customer';

    thread = new VendorMessageThread({
      vendor: vendorId,
      customer: customerId,
      opportunity: opportunityId || null,
      quote: quoteId || null,
      booking: bookingId || null,
      customerBooking: null,
      customerEvent: eventId || null,
      clientName,
      clientEmail: cust?.email || '',
      clientPhone: cust?.phone || '',
      eventName: serviceName || event?.title || 'Event Booking',
      eventType: event?.eventType || 'Service',
      eventDate: event?.eventDate || '',
      status: 'ACTIVE',
      messages: [],
    });
  }

  if (strict) {
    if (!thread || !contextFilter) throw new Error('LIFECYCLE_CONTEXT_REQUIRED');
    thread = await recordLifecycleThreadAtomically({ thread, contextFilter, logicalKey, sender, senderName, text, metadata, type, now });
  } else if (thread) {
    thread.lastMessageText = text;
    thread.lastMessageAt = now;
    thread.status = 'ACTIVE';

    if (!Array.isArray(thread.messages)) thread.messages = [];

    const isDup = thread.messages.some(message => message.metadata?.eventKey === logicalKey);

    if (!isDup) {
      thread.messages.push({
        sender: sender === 'VENDOR' ? 'VENDOR' : sender === 'CLIENT' ? 'CLIENT' : 'SYSTEM',
        senderName: senderName || (sender === 'CLIENT' ? 'Customer' : sender === 'VENDOR' ? 'Vendor Partner' : 'STARVNT Core'),
        text,
        isRead: false,
        createdAt: now,
        metadata: { ...(metadata || { type }), eventKey: logicalKey },
      });

      if (sender === 'CLIENT') {
        thread.unreadVendorCount = (thread.unreadVendorCount || 0) + 1;
      } else {
        thread.unreadClientCount = (thread.unreadClientCount || 0) + 1;
      }

      await thread.save().catch(() => null);
    }
  }

  if (eventId) {
    await guarded(EventMessage.findOneAndUpdate({ event: eventId, idempotencyKey: logicalKey }, { $setOnInsert: {
      event: eventId,
      booking: bookingId || null,
      senderType: sender === 'CLIENT' ? 'customer' : sender === 'VENDOR' ? 'vendor' : 'team',
      senderName: senderName || 'STARVNT Core',
      body: text,
      idempotencyKey: logicalKey,
      createdAt: now,
    } }, { upsert: true }));
  }

  if (sender === 'VENDOR' || sender === 'SYSTEM') {
    if (customerId) {
      await guarded(notifyCustomer({
        customerId,
        type: type || 'message',
        title: title || `${senderName}: ${text.slice(0, 60)}`,
        body: text,
        actionUrl: type === 'quote'
          ? (eventId ? `/customer/events/${eventId}/quotes` : '/customer/go/quotes')
          : (eventId ? `/customer/events/${eventId}/bookings` : '/customer/updates'),
        eventId: eventId ? String(eventId) : null,
        idempotencyKey: `customer:${logicalKey}`,
      }));
    }
  } else if (sender === 'CLIENT') {
    await guarded(notifyVendor({
      vendorId,
      title: title || `New message from ${senderName}`,
      message: text.slice(0, 160),
      type: 'MESSAGE',
      link: '/vendor/messages',
      idempotencyKey: `vendor:${logicalKey}`,
    }));
  }

  return thread;
}

async function syncCustomerBookingMessageToVendor({ event, bookingId, customerId, text }) {
  if (!bookingId) return;
  const booking = await commerceRepo.getBooking(bookingId);
  if (!booking || String(booking.event) !== String(event._id)) return;

  let option = null;
  try {
    option = await catalog.getOption(event, booking.optionId);
  } catch {
    return;
  }
  if (!option?.vendorId) return;

  const now = new Date();
  const senderName = event.contactName || event.hostName || 'Customer';
  const thread = await VendorMessageThread.findOneAndUpdate(
    { vendor: option.vendorId, customerBooking: booking._id },
    {
      $setOnInsert: {
        vendor: option.vendorId,
        customer: customerId,
        customerBooking: booking._id,
        customerEvent: event._id,
        clientName: senderName,
        eventName: event.title || booking.packageName || 'Event Booking',
        eventType: categoryLabel(booking.category),
        eventDate: event.eventDate || '',
        venueLocation: event.location?.address || event.city || '',
      },
      $set: {
        lastMessageText: text,
        lastMessageAt: now,
        status: 'ACTIVE',
      },
      $push: {
        messages: {
          sender: 'CLIENT',
          senderName,
          text,
          isRead: false,
          createdAt: now,
        },
      },
      $inc: { unreadVendorCount: 1 },
    },
    { upsert: true, new: true }
  ).lean();

  await notifyVendor({
    vendorId: option.vendorId,
    title: 'New customer message',
    message: `${senderName}: ${text.slice(0, 160)}`,
    type: 'MESSAGE',
    link: '/vendor/messages',
    idempotencyKey: `vendor.message.booking.${thread?._id || booking._id}.${String(text).slice(0, 64)}`,
    metadata: {
      threadId: thread?._id ? String(thread._id) : null,
      customerBookingId: String(booking._id),
      customerEventId: String(event._id),
    },
  });
}

async function syncCustomerRequirementMessageToVendor({ event, requirementId, optionId, customerId, text, customerMessageId = null }) {
  if (!requirementId) return;
  const requirements = await reqRepo.listRequirements(event._id);
  const requirement = requirements.find((r) => String(r._id) === String(requirementId));
  const selectedOptionId =
    typeof optionId === 'string' && optionId.startsWith('vs_')
      ? optionId
      : requirement?.selectedOptionId;
  if (!selectedOptionId) return;

  let option = null;
  try {
    option = await catalog.getOption(event, selectedOptionId);
  } catch {
    return;
  }
  if (!option?.vendorId || option.isDemo) return;

  const now = new Date();
  const senderName = event.contactName || event.hostName || 'Customer';
  const vendorServiceId = selectedOptionId.slice(3);
  if (customerMessageId) {
    const alreadySynced = await VendorMessageThread.exists({
      vendor: option.vendorId,
      customerRequirement: requirement._id,
      'messages.metadata.customerMessageId': String(customerMessageId),
    });
    if (alreadySynced) return;
  }
  const opportunity = await Opportunity.findOne({
    vendor: option.vendorId,
    customer: customerId,
    vendorService: vendorServiceId,
    eventDate: event.eventDate || new Date().toISOString().slice(0, 10),
    status: { $ne: 'EXPIRED' },
  }).sort({ createdAt: -1 }).lean();
  await VendorMessageThread.updateMany(
    {
      vendor: option.vendorId,
      customerRequirement: requirement._id,
      $or: [{ messages: { $exists: false } }, { messages: { $type: 'object' } }],
    },
    { $set: { messages: [] } }
  );
  const thread = await VendorMessageThread.findOneAndUpdate(
    { vendor: option.vendorId, customerRequirement: requirement._id },
    {
      $setOnInsert: {
        vendor: option.vendorId,
        customer: customerId,
        opportunity: opportunity?._id || null,
        customerRequirement: requirement._id,
        customerEvent: event._id,
        clientName: senderName,
        eventName: event.title || categoryLabel(requirement.category),
        eventType: categoryLabel(requirement.category),
        eventDate: event.eventDate || '',
        venueLocation: event.location?.address || event.city || '',
      },
      $set: {
        lastMessageText: text,
        lastMessageAt: now,
        status: 'ACTIVE',
      },
      $push: {
        messages: {
          sender: 'CLIENT',
          senderName,
          text,
          isRead: false,
          createdAt: now,
          metadata: {
            customerEventId: String(event._id),
            customerRequirementId: String(requirement._id),
            selectedOptionId,
            customerMessageId: customerMessageId ? String(customerMessageId) : null,
          },
        },
      },
      $inc: { unreadVendorCount: 1 },
    },
    { upsert: true, new: true }
  ).lean();

  await notifyVendor({
    vendorId: option.vendorId,
    title: 'New service message',
    message: `${senderName} · ${categoryLabel(requirement.category)}: ${text.slice(0, 140)}`,
    type: 'MESSAGE',
    link: '/vendor/messages',
    idempotencyKey: `vendor.message.requirement.${thread?._id || requirement._id}.${customerMessageId || String(text).slice(0, 64)}`,
    metadata: {
      threadId: thread?._id ? String(thread._id) : null,
      customerEventId: String(event._id),
      customerRequirementId: String(requirement._id),
      selectedOptionId,
    },
  });
}

async function backfillCustomerRequirementMessagesToVendor({ event, requirementId, customerId }) {
  if (!requirementId) return;
  const messages = await circleRepo.listMessages(event._id, { requirementId });
  for (const message of messages) {
    if (message.senderType !== 'customer') continue;
    await syncCustomerRequirementMessageToVendor({
      event,
      requirementId,
      customerId,
      text: message.body,
      customerMessageId: message._id,
    });
  }
}

async function resolveContext(event, { bookingId, requirementId }) {
  if (bookingId && bookingId !== 'null' && bookingId !== 'undefined') {
    if (mongoose.isValidObjectId(bookingId)) {
      const b = await commerceRepo.getBooking(bookingId);
      if (b && String(b.event) === String(event._id)) return { bookingId: b._id };
    }
  }
  if (requirementId && requirementId !== 'null' && requirementId !== 'undefined') {
    const reqs = await reqRepo.listRequirements(event._id);
    if (mongoose.isValidObjectId(requirementId)) {
      const matched = reqs.find((r) => String(r._id) === String(requirementId));
      if (matched) return { requirementId: matched._id };
    }
    const matchedCategory = reqs.find((r) => r.category === requirementId);
    if (matchedCategory) return { requirementId: matchedCategory._id };
  }
  return {};
}

export async function circle(customerId, eventId) {
  const event = await getOwnedEventOr404(customerId, eventId);
  const [bookings, requirements, messages] = await Promise.all([
    commerceRepo.listBookings(event._id),
    reqRepo.listRequirements(event._id),
    circleRepo.listAllMessages([event._id]),
  ]);
  const count = (pred) => messages.filter(pred).length;
  const contexts = [
    { key: 'event', label: 'Whole event', path: [event.title], messageCount: count((m) => !m.booking && !m.requirement) },
    ...bookings.map((b) => ({
      key: `booking:${b._id}`,
      bookingId: String(b._id),
      label: b.vendorName,
      status: b.status,
      path: [event.title, categoryLabel(b.category), b.vendorName, `Booking #${String(b._id).slice(-6).toUpperCase()}`],
      messageCount: count((m) => String(m.booking) === String(b._id)),
    })),
    ...requirements
      .filter((r) => messages.some((m) => String(m.requirement) === String(r._id)))
      .map((r) => ({
        key: `requirement:${r._id}`,
        requirementId: String(r._id),
        label: r.selectedOption?.vendorName || categoryLabel(r.category),
        path: [
          event.title,
          categoryLabel(r.category),
          r.selectedOption?.vendorName,
          r.selectedOption?.packageName,
        ].filter(Boolean),
        messageCount: count((m) => String(m.requirement) === String(r._id)),
      })),
  ];
  return { event: serializeEvent(event), contexts };
}

export async function listMessages(customerId, eventId, query = {}) {
  const event = await getOwnedEventOr404(customerId, eventId);
  if (query.threadId) {
    const thread = await ownedCustomerThread(customerId, query.threadId);
    if (String(thread.customerEvent) !== String(event._id)) throw notFound('Conversation not found in this event');
    return readCustomerThread(customerId, query.threadId);
  }
  const ctx = await resolveContext(event, query);
  if ((query.bookingId || query.requirementId) && !ctx.bookingId && !ctx.requirementId) throw notFound('Service conversation not found');
  await backfillCustomerRequirementMessagesToVendor({ event, requirementId: ctx.requirementId, customerId });

  const circleMsgs = (await circleRepo.listMessages(event._id, ctx)).map(serializeMessage);

  // Retrieve thread messages from VendorMessageThread so vendor replies appear seamlessly
  const threadFilter = { customer: customerId, customerEvent: event._id };
  if (ctx.bookingId) threadFilter.customerBooking = ctx.bookingId;
  else if (ctx.requirementId) threadFilter.customerRequirement = ctx.requirementId;
  const threadDocs = await VendorMessageThread.find(threadFilter).lean().catch(() => []);

  if (threadDocs.length > 0) {
    const unreadIds = threadDocs.filter((t) => (t.unreadClientCount || 0) > 0).map((t) => t._id);
    if (unreadIds.length > 0) {
      await VendorMessageThread.updateMany(
        { _id: { $in: unreadIds } },
        { $set: { unreadClientCount: 0 } }
      ).catch(() => null);
    }
  }

  const threadMsgs = [];
  for (const t of threadDocs) {
    if (Array.isArray(t.messages)) {
      for (const m of t.messages) {
        threadMsgs.push({
          id: String(m._id || `vm-${m.createdAt?.getTime?.() || Math.random()}`),
          senderType: m.sender === 'CLIENT' ? 'customer' : m.sender === 'VENDOR' ? 'vendor' : 'system',
          senderName: m.sender === 'CLIENT' ? 'You' : m.senderName || t.clientName || 'Vendor',
          body: m.text,
          createdAt: m.createdAt || t.lastMessageAt || t.updatedAt,
          bookingId: t.customerBooking ? String(t.customerBooking) : null,
          requirementId: t.customerRequirement ? String(t.customerRequirement) : null,
        });
      }
    }
  }

  // Combine and deduplicate circleMsgs and threadMsgs
  const combined = [...circleMsgs];
  for (const tm of threadMsgs) {
    const isDup = combined.some(
      (cm) => cm.body === tm.body && Math.abs(new Date(cm.createdAt) - new Date(tm.createdAt)) < 5000
    );
    if (!isDup) {
      combined.push(tm);
    }
  }

  combined.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

  return { messages: combined };
}

export async function postMessage(customerId, eventId, body = {}) {
  const event = await getOwnedEventOr404(customerId, eventId);
  const text = typeof body.body === 'string' ? body.body.trim() : '';
  if (!text || text.length > 2000) throw badRequest('INVALID_BODY', 'Message must be 1–2000 characters');
  if (body.threadId) {
    const thread = await ownedCustomerThread(customerId, body.threadId);
    if (String(thread.customerEvent) !== String(event._id)) throw notFound('Conversation not found in this event');
    return postCustomerThreadMessage(customerId, body.threadId, text);
  }
  const ctx = await resolveContext(event, {
    bookingId: body.bookingId || body.booking,
    requirementId: body.requirementId || body.service || body.requirement,
  });
  if ((body.bookingId || body.booking || body.requirementId || body.service || body.requirement) && !ctx.bookingId && !ctx.requirementId) throw notFound('Service conversation not found');
  await assertChatContactPolicy(text, { history: await circleRepo.recentMessages(event._id, ctx) });
  const m = await circleRepo.addMessage({
    event: event._id,
    booking: ctx.bookingId || null,
    requirement: ctx.requirementId || null,
    senderType: 'customer',
    senderCustomer: customerId,
    body: text,
  });

  await syncCustomerBookingMessageToVendor({ event, bookingId: ctx.bookingId, customerId, text });
  await syncCustomerRequirementMessageToVendor({
    event,
    requirementId: ctx.requirementId,
    optionId: body.optionId || body.selectedOptionId,
    customerId,
    text,
    customerMessageId: m._id,
  });
  return { message: serializeMessage(m) };
}

// ── Updates ────────────────────────────────────────────────────────────────
const IMPORTANT = ['payment', 'booking', 'completion', 'cancellation'];

export async function countUnreadTotal(customerId) {
  const { Booking, CustomerNotification } = await import('../models/index.js');
  const { CoreBooking } = await import('../../admin/models/CoreBooking.js');
  const events = await eventsRepo.listEventsForCustomer(customerId).catch(() => []);
  const validEventIds = new Set(events.map((e) => String(e._id)));
  const [userBookings, coreBookings] = await Promise.all([
    Booking.find({ customer: customerId }).lean().catch(() => []),
    CoreBooking.find({ customerId }).lean().catch(() => []),
  ]);
  const validBookingIds = new Set([
    ...userBookings.filter((b) => validEventIds.has(String(b.event))).map((b) => String(b._id)),
    ...userBookings.filter((b) => b.reservation).map((b) => String(b.reservation)),
    ...coreBookings.map((cb) => String(cb._id)),
    ...coreBookings.filter((cb) => cb.quoteId).map((cb) => String(cb.quoteId)),
  ]);

  const [notifications, threadDocs] = await Promise.all([
    circleRepo.listNotifications(customerId),
    VendorMessageThread.find({ customer: customerId, unreadClientCount: { $gt: 0 } }).lean().catch(() => []),
  ]);

  const unreadNotifs = notifications.filter((n) => {
    if (n.readAt) return false;
    if (n.event && !validEventIds.has(String(n.event))) return false;
    if (n.booking && !validBookingIds.has(String(n.booking))) return false;
    if (n.payload?.bookingId && !validBookingIds.has(String(n.payload.bookingId))) return false;
    if (events.length === 0) {
      const t = String(n.type || '').toLowerCase();
      const b = String(n.body || '').toLowerCase();
      const title = String(n.title || '').toLowerCase();
      if (
        ['completion', 'booking', 'payment', 'quote', 'message', 'event_day', 'enquiry'].includes(t) ||
        b.includes('bk-') ||
        b.includes('completion evidence') ||
        b.includes('started work') ||
        b.includes('evidence was uploaded') ||
        title.includes('evidence') ||
        title.includes('started work')
      ) {
        return false;
      }
    }
    return true;
  }).length;

  const threadUnread = threadDocs
    .filter((t) => !t.customerEvent || validEventIds.has(String(t.customerEvent)))
    .reduce((sum, t) => sum + (t.unreadClientCount || 0), 0);

  return unreadNotifs + threadUnread;
}

export async function updates(customerId) {
  const { Booking } = await import('../models/index.js');
  const { CoreBooking } = await import('../../admin/models/CoreBooking.js');
  const [notifications, events, sessions, unread, threads, userBookings, coreBookings] = await Promise.all([
    circleRepo.listNotifications(customerId),
    eventsRepo.listEventsForCustomer(customerId),
    auraRepo.listSessionsForCustomer(customerId),
    countUnreadTotal(customerId),
    VendorMessageThread.find({ customer: customerId })
      .populate('vendor', 'businessName category')
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .limit(30)
      .lean()
      .catch(() => []),
    Booking.find({ customer: customerId }).lean().catch(() => []),
    CoreBooking.find({ customerId }).lean().catch(() => []),
  ]);

  const titles = new Map(events.map((e) => [String(e._id), e.title]));
  const validEventIds = new Set(events.map((e) => String(e._id)));
  const validBookingIds = new Set([
    ...userBookings.filter((b) => validEventIds.has(String(b.event))).map((b) => String(b._id)),
    ...userBookings.filter((b) => b.reservation).map((b) => String(b.reservation)),
    ...coreBookings.map((cb) => String(cb._id)),
    ...coreBookings.filter((cb) => cb.quoteId).map((cb) => String(cb.quoteId)),
  ]);

  const validNotifications = notifications.filter((n) => {
    if (n.event && !validEventIds.has(String(n.event))) return false;
    if (n.booking && !validBookingIds.has(String(n.booking))) return false;
    if (n.payload?.bookingId && !validBookingIds.has(String(n.payload.bookingId))) return false;

    if (events.length === 0) {
      const t = String(n.type || '').toLowerCase();
      const b = String(n.body || '').toLowerCase();
      const title = String(n.title || '').toLowerCase();
      if (
        ['completion', 'booking', 'payment', 'quote', 'message', 'event_day', 'enquiry'].includes(t) ||
        b.includes('bk-') ||
        b.includes('completion evidence') ||
        b.includes('started work') ||
        b.includes('evidence was uploaded') ||
        title.includes('evidence') ||
        title.includes('started work')
      ) {
        return false;
      }
    }

    return true;
  });

  const validThreads = threads.filter((t) => {
    if (t.customerEvent && !validEventIds.has(String(t.customerEvent))) return false;
    return true;
  });

  const rawMessages = await circleRepo.listAllMessages(events.map((e) => e._id));
  const validMessages = rawMessages.filter((m) => {
    if (m.event && !validEventIds.has(String(m.event))) return false;
    if (events.length === 0) return false;
    return true;
  });

  return {
    unread,
    notifications: validNotifications.map((n) => {
      let defaultTo = n.actionUrl || null;
      if (!defaultTo && n.event) {
        const evId = String(n.event);
        const t = String(n.type || '').toLowerCase();
        if (['booking', 'payment', 'completion'].includes(t)) defaultTo = `/customer/events/${evId}/bookings`;
        else if (t === 'quote') defaultTo = `/customer/events/${evId}/quotes`;
        else if (t === 'message') defaultTo = `/customer/events/${evId}/circle`;
        else if (t === 'event_day') defaultTo = `/customer/events/${evId}/event-day`;
        else defaultTo = `/customer/events/${evId}`;
      }
      return {
        id: String(n._id),
        sourceType: n.payload?.messageId ? 'event_message' : 'notification',
        sourceId: String(n.payload?.messageId || n._id),
        channel: n.channel || 'IN_APP',
        readAt: n.readAt || null,
        type: n.type || 'system',
        important: IMPORTANT.includes(n.type),
        title: n.title,
        body: n.body,
        to: defaultTo,
        priority: n.priority || 'NORMAL',
        status: n.status || (n.readAt ? 'READ' : 'DELIVERED'),
        eventId: n.event ? String(n.event) : null,
        eventTitle: n.event ? titles.get(String(n.event)) || null : null,
        threadId: n.payload?.threadId ? String(n.payload.threadId) : null,
        read: Boolean(n.readAt),
        createdAt: n.createdAt,
      };
    }),
    threads: (validThreads || []).map((t) => {
      const evId = t.customerEvent ? String(t.customerEvent) : null;
      const serviceId = t.customerRequirement ? String(t.customerRequirement) : null;
      const bookingId = t.customerBooking ? String(t.customerBooking) : null;
      const toUrl = evId
        ? `/customer/events/${evId}/circle${bookingId ? `?booking=${bookingId}` : serviceId ? `?service=${serviceId}` : ''}`
        : '/customer/events';
      return {
        id: String(t._id),
        vendorName: t.vendor?.businessName || t.clientName || 'Vendor Partner',
        vendorCategory: t.vendor?.category || t.eventType || 'Service',
        eventName: t.eventName || (evId ? titles.get(evId) : null) || 'Event',
        lastMessageText: t.lastMessageText || '',
        lastMessageAt: t.lastMessageAt || t.updatedAt,
        unreadCount: t.unreadClientCount || 0,
        eventId: evId,
        bookingId: bookingId || null,
        serviceId: serviceId || null,
        requirementId: serviceId || null,
        to: toUrl,
      };
    }),
    vendorMessages: validMessages
      .filter((m) => m.senderType === 'vendor' || m.senderType === 'team' || m.senderType === 'customer')
      .slice(0, 30)
      .map((m) => {
        const evId = m.event ? String(m.event) : null;
        return {
          ...serializeMessage(m),
          eventId: evId,
          eventTitle: evId ? titles.get(evId) || null : null,
          to: evId
            ? `/customer/events/${evId}/circle${m.booking ? `?booking=${m.booking}` : m.requirement ? `?service=${m.requirement}` : ''}`
            : '/customer/events',
        };
      }),
    auraConversations: sessions.map((s) => ({
      sessionId: s._id,
      eventId: s.event ? String(s.event) : null,
      eventTitle: s.event ? titles.get(String(s.event)) || 'Event Planning' : 'General Planning',
      updatedAt: s.updatedAt,
    })),
  };
}

export async function readAll(customerId) {
  const [r] = await Promise.all([
    circleRepo.markAllRead(customerId),
    VendorMessageThread.updateMany(
      { customer: customerId },
      { $set: { unreadClientCount: 0 } }
    ).catch(() => null),
  ]);
  return { marked: r?.modifiedCount || 0, unread: 0 };
}

export async function readOne(customerId, notificationId) {
  const r = await circleRepo.markOneRead(customerId, notificationId);
  const unread = await countUnreadTotal(customerId);
  return { ok: true, marked: r?.modifiedCount || 0, unread };
}

export const unreadCount = (customerId) => countUnreadTotal(customerId);
