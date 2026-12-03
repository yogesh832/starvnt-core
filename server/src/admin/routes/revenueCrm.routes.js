import { Router } from 'express';
import { requireAdminAuth, requirePermission } from '../middleware/requireAdminAuth.js';
import { adminActor } from '../services/bookingWorkflow.service.js';
import { EventRequirement, CustomerEvent } from '../../customer/models/index.js';
import { FollowUp } from '../../external/models/FollowUp.js';
import { AdminUser } from '../models/AdminUser.js';
import { VendorOrganization } from '../../external/models/VendorOrganization.js';
import { crmLead, linkedLeadRecords, updateCrmLead, createStaffFollowUp, completeStaffFollowUp, revenueCrmReport, crmSourcingOptions, sourceCrmVendor } from '../services/revenueCrm.service.js';
const router = Router();
const h = handler => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
const eventFields = 'title eventType eventDate customer city guestCount budget budgetMin budgetMax';
const canAssign = actor => actor.role === 'SUPER_ADMIN' || actor.permissions.includes('leads.assign');
const activeOwners = actor => canAssign(actor)
  ? AdminUser.find({ status: 'ACTIVE', $or: [{ role: 'SUPER_ADMIN' }, { permissions: 'leads.update' }] }).select('_id email fullName').lean()
  : [];
router.use(requireAdminAuth, requirePermission('leads.read'));
router.get('/', h(async (req, res) => {
  const actor = adminActor(req.admin);
  const leads = await EventRequirement.find(canAssign(actor) ? {} : { 'crm.owner': actor.id }).sort({ updatedAt: -1 }).limit(101).lean();
  const truncated = leads.length > 100;
  if (truncated) leads.pop();
  const events = await CustomerEvent.find({ _id: { $in: leads.map(lead => lead.event) } }).select(eventFields).lean();
  const followUps = await FollowUp.find({ scope: 'STAFF', requirement: { $in: leads.map(lead => lead._id) } }).sort({ dueDate: 1 }).lean();
  const owners = await activeOwners(actor);
  res.json({ ok: true, leads: leads.map(lead => ({ ...lead, eventDetails: events.find(event => String(event._id) === String(lead.event)),
    followUps: followUps.filter(item => String(item.requirement) === String(lead._id)) })), owners, truncated });
}));
router.get('/report', h(async (req, res) => res.json(await revenueCrmReport(adminActor(req.admin), Number(req.query.days || 30)))));
router.get('/market', requirePermission('vendors.read'), h(async (req, res) => {
  const actor = adminActor(req.admin);
  const days = Number(req.query.days || 30);
  if (![7, 30, 90].includes(days)) return res.status(400).json({ error: 'INVALID_PERIOD', message: 'Choose 7, 30 or 90 days.' });
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  const cityKey = field => ({ $toLower: { $trim: { input: { $ifNull: [field, ''] } } } });
  const [demand, supply] = await Promise.all([
    EventRequirement.aggregate([
      { $match: { createdAt: { $gte: start, $lt: end }, ...(!canAssign(actor) && { 'crm.owner': actor.id }) } },
      { $lookup: { from: CustomerEvent.collection.name, localField: 'event', foreignField: '_id', as: 'eventDetails' } },
      { $unwind: { path: '$eventDetails', preserveNullAndEmptyArrays: true } },
      { $group: { _id: { city: cityKey('$eventDetails.city'), category: { $ifNull: ['$category', ''] } }, count: { $sum: 1 } } },
    ]),
    VendorOrganization.aggregate([
      { $match: { activationState: 'ACTIVE', isCommerciallyActive: true, isRestricted: { $ne: true }, status: { $nin: ['SUSPENDED', 'REJECTED'] } } },
      { $group: { _id: cityKey('$location'), count: { $sum: 1 } } },
    ]),
  ]);
  const locations = new Map();
  for (const { _id: { city, category }, count } of demand) {
    if (!locations.has(city)) locations.set(city, { key: city, leads: 0, vendors: 0, services: [] });
    const row = locations.get(city);
    row.leads += count;
    row.services.push({ category, count });
  }
  for (const { _id: city, count } of supply) {
    if (!locations.has(city)) locations.set(city, { key: city, leads: 0, vendors: 0, services: [] });
    locations.get(city).vendors = count;
  }
  const rows = [...locations.values()].sort((a, b) => b.leads - a.leads || b.vendors - a.vendors || a.key.localeCompare(b.key));
  res.json({
    start, end, leadScope: canAssign(actor) ? 'All accessible requirements' : 'Requirements assigned to you',
    totalLocations: rows.length,
    totalLeads: rows.reduce((sum, row) => sum + row.leads, 0),
    totalVendors: rows.reduce((sum, row) => sum + row.vendors, 0),
    locations: rows.slice(0, 100),
  });
}));
router.get('/:id', h(async (req, res) => {
  const actor = adminActor(req.admin);
  const lead = await crmLead(req.params.id, actor);
  if (req.query.view !== 'workspace') return res.json({ ok: true, lead, ...await linkedLeadRecords(lead) });
  const [records, eventDetails, followUps, owners] = await Promise.all([
    linkedLeadRecords(lead),
    CustomerEvent.findById(lead.event).select(eventFields).lean(),
    FollowUp.find({ scope: 'STAFF', requirement: lead._id }).sort({ dueDate: 1 }).lean(),
    activeOwners(actor),
  ]);
  res.json({
    ok: true,
    lead: { ...lead.toObject(), eventDetails, followUps },
    owners,
    opportunityCount: records.opportunities.length,
    quotes: records.quotes.map(quote => ({
      _id: quote._id, serviceName: quote.serviceName, quoteReference: quote.quoteReference, status: quote.status,
      totalAmount: quote.pricingBreakdown?.totalAmount, versionCount: quote.commercialVersions?.length ?? 0,
    })),
    bookings: records.bookings.map(booking => ({
      _id: booking._id, bookingReference: booking.bookingReference, serviceName: booking.serviceName,
      bookingStatus: booking.bookingStatus, paymentStatus: booking.paymentStatus, totalAmount: booking.totalAmount,
    })),
  });
}));
router.post('/:id', requirePermission('leads.update'), h(async (req, res) => res.json({ ok: true, lead: await updateCrmLead(req.params.id, req.body, adminActor(req.admin)) })));
router.post('/:id/followups', requirePermission('leads.update'), h(async (req, res) => res.status(201).json({ ok: true, followUp: await createStaffFollowUp(req.params.id, req.body, adminActor(req.admin)) })));
router.get('/:id/options', h(async (req, res) => res.json(await crmSourcingOptions(req.params.id, adminActor(req.admin)))));
router.post('/:id/source', requirePermission('leads.update'), h(async (req, res) => res.status(201).json({ ok: true, opportunity: await sourceCrmVendor(req.params.id, req.body, adminActor(req.admin)) })));
router.post('/followups/:id/complete', requirePermission('leads.update'), h(async (req, res) => res.json({ ok: true, followUp: await completeStaffFollowUp(req.params.id, req.body, adminActor(req.admin)) })));
export default router;
