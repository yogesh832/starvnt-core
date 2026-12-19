import { Router } from 'express';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { VendorBlockout } from '../../external/models/VendorBlockout.js';
import { VendorOrganization } from '../../external/models/VendorOrganization.js';
import { VendorResource } from '../../external/models/VendorResource.js';
import { VendorService } from '../../external/models/VendorService.js';
import { checkTrueAvailability } from '../../external/services/availability.service.js';
import { withVendorSchedule } from '../../external/services/scheduleLock.js';
import { serializeExternalBooking, privateExternalAttachmentUrl } from '../../external/routes/externalBookings.routes.js';
import { EXTERNAL_CHANNELS, EXTERNAL_TRANSITIONS, externalReservesCapacity } from '../../common/externalBookingContract.js';
import { schedulingError, validDate } from '../../common/scheduleRules.js';
import { requirePermission } from '../middleware/requireAdminAuth.js';
import { recordAudit, auditContext } from '../utils/audit.js';
import { asyncHandler as h } from '../../customer/utils/http.js';

// Mounted behind the existing admin authentication + vendors.read boundary.
const router = Router();
const has = (admin, permission) => admin.role === 'SUPER_ADMIN' || admin.permissions.includes(permission);
const reviewOf = row => [...(row.history || [])].reverse().find(entry => entry.action === 'EXTERNAL_ADMIN_REVIEW')?.after?.review || 'UNREVIEWED';
const literal = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function queryText(value, label) {
  if (typeof value !== 'string' || value.length > 160) throw schedulingError('INVALID_FILTER', `Use a ${label} up to 160 characters.`);
  return value.trim();
}
function visible(row, admin, detail = false) {
  const full = serializeExternalBooking(row);
  const pii = has(admin, 'availability.personal.read'), finance = has(admin, 'payments.read');
  const result = {
    _id: full._id, vendor: full.vendor, date: full.date, endDate: full.endDate,
    startTime: full.startTime, endTime: full.endTime, startAt: full.startAt, endAt: full.endAt,
    timezone: full.timezone, allDay: full.allDay, scope: full.scope, vendorService: full.vendorService,
    resourceIds: full.resourceIds, status: full.status, revision: full.revision,
    source: 'VENDOR_PRIVATE', verificationStatus: 'REPORTED', review: reviewOf(row),
    createdAt: full.createdAt, updatedAt: full.updatedAt,
    external: pii ? full.external : { eventType: full.external?.eventType },
    serviceLocation: pii ? full.serviceLocation : { city: full.serviceLocation?.city },
    externalBooking: {
      lifecycle: full.externalBooking.lifecycle, acquisitionChannel: full.externalBooking.acquisitionChannel,
      holdExpiresAt: full.externalBooking.holdExpiresAt, buffers: full.externalBooking.buffers,
      ...(pii ? { eventName: full.externalBooking.eventName, guestCount: full.externalBooking.guestCount } : {}),
      ...(finance ? { totalAmount: full.externalBooking.totalAmount, agreedAdvance: full.externalBooking.agreedAdvance, nextPaymentDueAt: full.externalBooking.nextPaymentDueAt } : {}),
    },
    financials: finance ? full.financials : null,
  };
  if (detail) {
    result.externalBooking.allocations = full.externalBooking.allocations;
    result.externalBooking.lineItems = (full.externalBooking.lineItems || []).map(line => ({ service: line.service, quantity: line.quantity, ...(pii ? { name: line.name } : {}), ...(finance ? { unitPrice: line.unitPrice } : {}) }));
    if (pii && finance) {
      result.externalBooking.attachments = full.externalBooking.attachments;
      result.externalBooking.receipts = full.externalBooking.receipts;
      result.externalBooking.refunds = full.externalBooking.refunds;
      result.history = (full.history || []).map(({ requestHash, ...entry }) => entry);
    }
  }
  return result;
}
const access = admin => ({ personalDataVisible: has(admin, 'availability.personal.read'), financialDataVisible: has(admin, 'payments.read'), documentsVisible: has(admin, 'availability.personal.read') && has(admin, 'payments.read') });
async function ownedRecord(id) {
  if (!mongoose.isValidObjectId(id)) throw schedulingError('RECORD_NOT_FOUND', 'External booking not found.', 404);
  const row = await VendorBlockout.findOne({ _id: id, recordType: 'EXTERNAL_COMMITMENT' });
  if (!row) throw schedulingError('RECORD_NOT_FOUND', 'External booking not found.', 404);
  return row;
}
async function audited(req, action, records) {
  await recordAudit({ ...auditContext(req), action, targetType: 'ExternalBooking', targetId: records.map(row => String(row._id)).join(','), reason: 'Vendor-reported external booking operational review' });
}
router.use((req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
router.get('/', h(async (req, res) => {
  const filter = { recordType: 'EXTERNAL_COMMITMENT' };
  if (req.query.vendor) {
    if (!mongoose.isValidObjectId(req.query.vendor)) throw schedulingError('INVALID_VENDOR', 'Use a valid Partner ID.');
    filter.vendor = new mongoose.Types.ObjectId(req.query.vendor);
  }
  for (const [key, field, values] of [['source', 'externalBooking.acquisitionChannel', EXTERNAL_CHANNELS], ['lifecycle', 'externalBooking.lifecycle', Object.keys(EXTERNAL_TRANSITIONS)]]) {
    if (req.query[key]) { if (!values.includes(req.query[key])) throw schedulingError('INVALID_FILTER', `Choose a valid ${key}.`); filter[field] = req.query[key]; }
  }
  if (req.query.from && !validDate(req.query.from) || req.query.to && !validDate(req.query.to) || req.query.from && req.query.to && req.query.from > req.query.to) throw schedulingError('INVALID_DATE', 'Use a valid event date range.');
  if (req.query.from) filter.$or = [{ endDate: { $gte: req.query.from } }, { endDate: null, date: { $gte: req.query.from } }];
  if (req.query.to) filter.date = { $lte: req.query.to };
  if (req.query.location) filter['serviceLocation.city'] = { $regex: literal(queryText(req.query.location, 'city')), $options: 'i' };
  const vendorFilter = {};
  if (req.query.category) vendorFilter.category = { $regex: `^${literal(queryText(req.query.category, 'category'))}$`, $options: 'i' };
  if (req.query.partnerName) vendorFilter.businessName = { $regex: literal(queryText(req.query.partnerName, 'Partner name')), $options: 'i' };
  const page = Number(req.query.page ?? 0);
  if (!Number.isInteger(page) || page < 0 || page > 10000) throw schedulingError('INVALID_PAGE', 'Use a valid page number.');
  if (req.query.review && !['UNREVIEWED', 'FLAGGED', 'RESOLVED'].includes(req.query.review)) throw schedulingError('INVALID_FILTER', 'Choose a valid review state.');
  if (req.query.conflict) {
    if (req.query.conflict !== 'recorded') throw schedulingError('INVALID_FILTER', 'Choose a valid recorded conflict filter.');
    filter.status = 'CONFLICT_REVIEW';
  }
  // Filter before pagination, including review flags, so an empty filtered page never hides matching rows.
  const pipeline = [{ $match: filter }, { $lookup: { from: VendorOrganization.collection.name, localField: 'vendor', foreignField: '_id', as: 'partner' } }, { $unwind: { path: '$partner', preserveNullAndEmptyArrays: true } }];
  if (Object.keys(vendorFilter).length) pipeline.push({ $match: Object.fromEntries(Object.entries(vendorFilter).map(([key, value]) => [`partner.${key}`, value])) });
  if (req.query.review) pipeline.push({ $set: { lastReview: { $arrayElemAt: [{ $filter: { input: { $ifNull: ['$history', []] }, as: 'entry', cond: { $eq: ['$$entry.action', 'EXTERNAL_ADMIN_REVIEW'] } } }, -1] } } }, { $match: { $expr: { $eq: [{ $ifNull: ['$lastReview.after.review', 'UNREVIEWED'] }, req.query.review] } } });
  pipeline.push({ $sort: { date: -1, _id: -1 } }, { $skip: page * 25 }, { $limit: 26 });
  const rows = await VendorBlockout.aggregate(pipeline);
  const records = rows.slice(0, 25).map(row => ({ ...visible(row, req.admin), vendorName: row.partner?.businessName || 'Partner', category: row.partner?.category || '' }));
  await audited(req, 'EXTERNAL_BOOKING_REGISTRY_READ', records);
  res.json({ ok: true, records, page, hasMore: rows.length > 25, ...access(req.admin) });
}));
router.get('/:id', h(async (req, res) => {
  const row = await ownedRecord(req.params.id);
  const [partner, resources, services] = await Promise.all([
    VendorOrganization.findById(row.vendor).select('businessName category').lean(),
    VendorResource.find({ _id: { $in: row.resourceIds }, vendor: row.vendor }).select('name capacityUnits type').lean(),
    VendorService.find({ _id: { $in: [row.vendorService, ...(row.externalBooking?.lineItems || []).map(line => line.service)].filter(Boolean) }, vendor: row.vendor }).select('name category status').lean(),
  ]);
  const check = externalReservesCapacity(row) && row.status !== 'CANCELLED'
    ? await checkTrueAvailability({ ...row.toObject(), vendorId: row.vendor, vendorServiceId: row.vendorService, requestedResources: row.resourceIds, requestedResourceUnits: Object.fromEntries((row.externalBooking?.allocations || []).map(a => [String(a.resource), a.units])), buffers: row.externalBooking?.buffers, excludeId: row._id })
    : { feasible: true, conflicts: [], reason: null };
  // Conflict details can contain other private record references; expose only operational type and reason.
  const conflicts = check.conflicts.map(item => ({ type: item.type, detail: item.detail }));
  const booking = { ...visible(row, req.admin, true), vendorName: partner?.businessName || 'Partner', category: partner?.category || '', resources, services, conflicts, conflictCheckedAt: new Date(), capacityReserved: row.status !== 'CANCELLED' && !!externalReservesCapacity(row) };
  await audited(req, access(req.admin).documentsVisible ? 'EXTERNAL_BOOKING_PRIVATE_DETAIL_READ' : 'EXTERNAL_BOOKING_DETAIL_READ', [row]);
  res.json({ ok: true, booking, ...access(req.admin) });
}));
router.post('/:id/review', requirePermission('vendors.update'), h(async (req, res) => {
  const { review, reason, revision, idempotencyKey } = req.body || {};
  if (!['FLAGGED', 'RESOLVED'].includes(review) || typeof reason !== 'string' || reason.trim().length < 5 || reason.length > 500 || !Number.isInteger(revision) || typeof idempotencyKey !== 'string' || !idempotencyKey || idempotencyKey.length > 160) throw schedulingError('INVALID_REVIEW', 'Choose a review state, reason, current revision and request key.');
  const existing = await ownedRecord(req.params.id);
  const hash = crypto.createHash('sha256').update(JSON.stringify({ review, reason: reason.trim(), revision })).digest('hex');
  const row = await withVendorSchedule(existing.vendor, async assertLease => {
    const current = await ownedRecord(req.params.id);
    const previous = current.history.find(entry => entry.action === 'EXTERNAL_ADMIN_REVIEW' && entry.actor === String(req.admin._id) && entry.idempotencyKey === idempotencyKey);
    if (previous) { if (previous.requestHash !== hash) throw schedulingError('IDEMPOTENCY_CONFLICT', 'This request key belongs to a different review.', 409); return current; }
    if (current.revision !== revision) throw schedulingError('REVISION_CONFLICT', 'The booking changed. Refresh before reviewing.', 409);
    const before = reviewOf(current);
    if (review === before || review === 'RESOLVED' && before !== 'FLAGGED') throw schedulingError('INVALID_REVIEW_TRANSITION', 'Flag a record before resolving its review.', 409);
    await assertLease();
    const updated = await VendorBlockout.findOneAndUpdate({ _id: current._id, revision }, { $inc: { revision: 1 }, $push: { history: { actor: String(req.admin._id), role: req.admin.role, action: 'EXTERNAL_ADMIN_REVIEW', at: new Date(), reason: reason.trim(), before: { review: before }, after: { review }, idempotencyKey, requestHash: hash } } }, { new: true, runValidators: true });
    if (!updated) throw schedulingError('REVISION_CONFLICT', 'The booking changed. Refresh before reviewing.', 409);
    return updated;
  });
  // The atomic embedded history is the durable audit; original Partner declarations and payment truth stay intact.
  res.json({ ok: true, review: reviewOf(row), revision: row.revision });
}));
router.get('/:id/attachments/:attachmentId/download', requirePermission('availability.personal.read', 'payments.read'), h(async (req, res) => {
  const row = await ownedRecord(req.params.id), attachment = row.externalBooking?.attachments?.id(req.params.attachmentId);
  if (!attachment) throw schedulingError('ATTACHMENT_NOT_FOUND', 'Private document not found.', 404);
  await audited(req, 'EXTERNAL_BOOKING_ADMIN_DOCUMENT_ACCESS', [row]);
  res.json(privateExternalAttachmentUrl(attachment));
}));
export default router;
