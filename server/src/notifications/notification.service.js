import { observeProduct } from '../common/productObservability.js';
import { publishCustomerUpdate } from '../common/customerLiveUpdates.js';
import { communicationAllowed } from '../foundation/consent.service.js';
import { NotificationPreference } from './preferences.models.js';
import { incrementMetric } from '../metrics.js';
import { CustomerNotification } from '../customer/models/index.js';
import { Notification as VendorNotification } from '../external/models/Notification.js';
import { wakePushWorker } from './push.worker.js';
import { dispatchChannel } from './channels.service.js';
import { renderNotificationTemplate } from './templates.service.js';

const PRIORITIES = new Set(['CRITICAL', 'HIGH', 'NORMAL', 'LOW']);
const CHANNELS = new Set(['IN_APP', 'PUSH', 'SMS', 'WHATSAPP', 'EMAIL']);

function cleanPriority(priority) {
  const value = String(priority || 'NORMAL').toUpperCase();
  return PRIORITIES.has(value) ? value : 'NORMAL';
}

function cleanChannel(channel) {
  const value = String(channel || 'IN_APP').toUpperCase();
  return CHANNELS.has(value) ? value : 'IN_APP';
}

function compactText(value, max = 240) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, max);
}

function dedupeKey(prefix, parts) {
  return [prefix, ...parts.map((p) => String(p || '').trim()).filter(Boolean)].join(':');
}

async function createOnce(Model, findFilter, doc) {
  if (doc.idempotencyKey) {
    const existing = await Model.findOne(findFilter).lean();
    if (existing) { await observeProduct('notification', 'DUPLICATE'); return { notification: existing, created: false }; }
  }
  try {
    const created = await Model.create(doc);
    incrementMetric('starvnt_notifications_created_total', { type: doc.type });
    await observeProduct('notification', 'CREATED');
    return { notification: created.toObject(), created: true };
  } catch (err) {
    if (err?.code === 11000 && doc.idempotencyKey) {
      const existing = await Model.findOne(findFilter).lean();
      if (existing) { await observeProduct('notification', 'DUPLICATE'); return { notification: existing, created: false }; }
    }
    throw err;
  }
}

async function deliverExternalChannel({
  Model,
  notificationId,
  channel,
  recipient,
  title,
  body,
  actionUrl,
  surface,
  template,
  variables,
  dispatch = dispatchChannel,
}) {
  if (!['EMAIL', 'SMS', 'WHATSAPP'].includes(channel) || !recipient) return null;
  try {
    const outcome = await dispatch({
      channel,
      recipient,
      title,
      body,
      actionUrl,
      surface,
      template,
      variables,
    });
    if (outcome?.sent) {
      await Model.updateOne(
        { _id: notificationId },
        {
          $set: {
            provider: outcome.provider || channel,
            providerMessageId: outcome.messageId || null,
            sentAt: new Date(),
          },
        },
      ).catch(() => {});
    }
    return outcome;
  } catch (err) {
    await Model.updateOne(
      { _id: notificationId },
      {
        $set: {
          failureReason: String(err?.message || 'CHANNEL_SEND_FAILED').slice(0, 240),
          failedAt: new Date(),
        },
      },
    ).catch(() => {});
    return { sent: false, error: err?.message || 'CHANNEL_SEND_FAILED' };
  }
}

export async function notifyCustomer({
  customerId,
  eventId = null,
  bookingId = null,
  type = 'system',
  priority = 'NORMAL',
  title = '',
  body = '',
  actionUrl = null,
  templateId = null,
  variables = {},
  language = 'en',
  idempotencyKey = null,
  payload = {},
  channel = 'IN_APP',
  recipient = null,
  purpose = null,
  vendorId = null,
} = {}) {
  const requestedChannel = cleanChannel(channel);
  const rendered = templateId
    ? await renderNotificationTemplate({
        templateId,
        variables,
        channel: requestedChannel,
        language,
        fallbackTitle: title,
        fallbackBody: body,
      })
    : { template: null, title, body };
  const finalTitle = rendered.title;
  const finalBody = rendered.body;
  if (!customerId || !finalTitle) return { notification: null, created: false, skipped: true };
  purpose = purpose || (/marketing|campaign|referral|promotion|growth|loyalty/i.test(type) ? 'MARKETING' : /personaliz/i.test(type) ? 'PERSONALIZATION' : 'TRANSACTIONAL');
  if (!await communicationAllowed(customerId, { purpose, channel: requestedChannel, vendorId })) return { notification: null, created: false, skipped: true, reason: 'CONSENT_REQUIRED' };
  payload = { ...payload, purpose };
  const policy = await NotificationPreference.findById(`CUSTOMER:${customerId}`).lean();
  if (policy?.disabledTypes?.map(t => t.toLowerCase()).includes(type.toLowerCase())) return { notification: null, created: false, skipped: true };
  const destination = type.toLowerCase().includes('quote') ? '/quotes' : /payment|booking|cancellation|completion/i.test(type) ? '/bookings' : /message/i.test(type) ? '/circle' : '';
  actionUrl = actionUrl || (eventId ? `/customer/events/${eventId}${destination}${bookingId ? `#${bookingId}` : ''}` : '/customer/updates');
  const key = idempotencyKey || dedupeKey(`customer.${type}`, [customerId, eventId, bookingId, payload.quoteId, payload.paymentId, payload.messageId, payload.threadId, payload.revision, finalTitle]);
  const result = await createOnce(
    CustomerNotification,
    { idempotencyKey: key },
    {
      customer: customerId,
      event: eventId,
      booking: bookingId,
      type,
      priority: cleanPriority(priority),
      channel: requestedChannel === 'PUSH' ? 'IN_APP' : requestedChannel,
      templateId,
      recipient,
      title: compactText(finalTitle, 140),
      body: compactText(finalBody, 500),
      actionUrl,
      payload,
      idempotencyKey: key,
      status: 'DELIVERED',
      provider: 'STARVNT_CORE',
      sentAt: new Date(),
      deliveredAt: new Date(),
    }
  );
  if (result.created) {
    publishCustomerUpdate(customerId);
    wakePushWorker();
    const emailOptIn = policy?.channels?.EMAIL === true && recipient && String(recipient).includes('@');
    const externalChannel = ['EMAIL', 'SMS', 'WHATSAPP'].includes(requestedChannel)
      ? requestedChannel
      : emailOptIn && ['CRITICAL', 'HIGH'].includes(cleanPriority(priority))
        ? 'EMAIL'
        : null;
    if (externalChannel) {
      result.channelDelivery = await deliverExternalChannel({
        Model: CustomerNotification,
        notificationId: result.notification._id,
        channel: externalChannel,
        recipient,
        title: compactText(finalTitle, 140),
        body: compactText(finalBody, 500),
        actionUrl,
        surface: 'CUSTOMER',
        template: rendered.template,
        variables,
      });
    }
  }
  return result;
}

export async function notifyVendor({
  vendorId,
  type = 'SYSTEM',
  priority = 'NORMAL',
  title = '',
  message = '',
  link = '/vendor/dashboard',
  templateId = null,
  variables = {},
  language = 'en',
  idempotencyKey = null,
  metadata = {},
  channel = 'IN_APP',
  recipient = null,
} = {}) {
  const requestedChannel = cleanChannel(channel);
  const rendered = templateId
    ? await renderNotificationTemplate({
        templateId,
        variables,
        channel: requestedChannel,
        language,
        fallbackTitle: title,
        fallbackBody: message,
      })
    : { template: null, title, body: message };
  const finalTitle = rendered.title;
  const finalMessage = rendered.body;
  if (!vendorId || !finalTitle) return { notification: null, created: false, skipped: true };
  const policy = await NotificationPreference.findById(`VENDOR:${vendorId}`).lean();
  if (policy?.disabledTypes?.map(t => t.toLowerCase()).includes(type.toLowerCase())) return { notification: null, created: false, skipped: true };
  const cleanType = String(type || 'SYSTEM').toUpperCase();
  const key = idempotencyKey || dedupeKey(`vendor.${cleanType}`, [vendorId, metadata?.opportunityId, metadata?.quoteId, metadata?.bookingId, metadata?.paymentId, metadata?.messageId, metadata?.threadId, metadata?.revision, finalTitle]);
  const result = await createOnce(
    VendorNotification,
    { idempotencyKey: key },
    {
      vendor: vendorId,
      title: compactText(finalTitle, 140),
      message: compactText(finalMessage, 500),
      type: cleanType,
      priority: cleanPriority(priority),
      channel: requestedChannel === 'PUSH' ? 'IN_APP' : requestedChannel,
      templateId,
      recipient,
      link,
      idempotencyKey: key,
      status: 'DELIVERED',
      provider: 'STARVNT_CORE',
      sentAt: new Date(),
      deliveredAt: new Date(),
      metadata,
    }
  );
  if (result.created) {
    wakePushWorker();
    const emailOptIn = policy?.channels?.EMAIL === true && recipient && String(recipient).includes('@');
    const externalChannel = ['EMAIL', 'SMS', 'WHATSAPP'].includes(requestedChannel)
      ? requestedChannel
      : emailOptIn && ['CRITICAL', 'HIGH'].includes(cleanPriority(priority))
        ? 'EMAIL'
        : null;
    if (externalChannel) {
      result.channelDelivery = await deliverExternalChannel({
        Model: VendorNotification,
        notificationId: result.notification._id,
        channel: externalChannel,
        recipient,
        title: compactText(finalTitle, 140),
        body: compactText(finalMessage, 500),
        actionUrl: link,
        surface: 'VENDOR',
        template: rendered.template,
        variables,
      });
    }
  }
  return result;
}

