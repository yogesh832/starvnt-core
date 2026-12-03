import express from 'express';
import mongoose from 'mongoose';
import { requireAdminAuth, requirePermission } from '../middleware/requireAdminAuth.js';
import { GrowthProspect, prospectTypes, prospectStages } from '../models/GrowthProspect.js';
import { commandKey, requestHash, workflowError } from '../services/bookingWorkflow.service.js';
import { asyncHandler as h } from '../../customer/utils/http.js';

const router = express.Router();
const fields = { name: 140, city: 100, specialty: 160, contact: 140, email: 254, source: 140, notes: 1500 };
const transitions = {
  NEW: ['CONTACTED', 'CLOSED'],
  CONTACTED: ['QUALIFIED', 'CLOSED'],
  QUALIFIED: ['HANDED_OFF', 'CLOSED'],
  HANDED_OFF: ['CLOSED'],
  CLOSED: [],
};
const fail = (code, message, status) => { throw workflowError(code, message, status); };
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
const hideInternalFields = ({ dedupeKey, createKey, createHash, history, __v, ...record }) => ({
  ...record,
  ...(history && { history: history.map(({ key, hash, ...entry }) => entry) }),
});

function readFields(body) {
  const data = Object.fromEntries(Object.entries(fields).map(([field, limit]) => {
    const text = typeof body[field] === 'string' ? body[field].trim() : '';
    if (text.length > limit) fail('PROSPECT_FIELD_TOO_LONG', `${field} must contain ${limit} characters or fewer.`);
    return [field, text];
  }));
  if (!data.name || !data.city) fail('PROSPECT_NAME_REQUIRED', 'Enter the prospect name and city.');
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) fail('PROSPECT_EMAIL_INVALID', 'Enter a valid business email.');
  if (body.nextFollowUpAt) {
    const value = body.nextFollowUpAt;
    if (typeof value !== 'string' || !/(Z|[+-]\d{2}:?\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) {
      fail('PROSPECT_DATE_INVALID', 'Enter a valid follow-up timestamp with a timezone.');
    }
  }
  return { ...data, nextFollowUpAt: body.nextFollowUpAt ? new Date(body.nextFollowUpAt).toISOString() : null };
}

function dedupe(type, { name, city }) {
  return requestHash([type, normalize(name), normalize(city)]);
}

function routeId(req) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) fail('PROSPECT_NOT_FOUND', 'Prospect not found.', 404);
  return req.params.id;
}

router.use(requireAdminAuth, requirePermission('growth.read'));

router.get('/', h(async (req, res) => {
  const { type, stage, q, page: rawPage = '0' } = req.query;
  const page = Number(rawPage);
  if (!prospectTypes.includes(type) || (stage && !prospectStages.includes(stage)) || !Number.isInteger(page) || page < 0 || page > 1000) {
    fail('PROSPECT_FILTER_INVALID', 'Choose a valid prospect type, stage and page.');
  }
  const search = typeof q === 'string' ? q.trim().slice(0, 140) : '';
  const filter = { type };
  if (stage) filter.stage = stage;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = ['name', 'city', 'specialty'].map(field => ({ [field]: { $regex: escaped, $options: 'i' } }));
  }
  const [rows, counts] = await Promise.all([
    GrowthProspect.find(filter).select('_id name city specialty stage nextFollowUpAt').sort({ updatedAt: -1, _id: -1 }).skip(page * 25).limit(26).lean(),
    GrowthProspect.aggregate([{ $match: { type } }, { $group: { _id: '$stage', count: { $sum: 1 } } }]),
  ]);
  res.json({ prospects: rows.slice(0, 25), hasNext: rows.length > 25, counts: Object.fromEntries(counts.map(row => [row._id, row.count])) });
}));

router.get('/:id', h(async (req, res) => {
  const row = await GrowthProspect.findById(routeId(req)).lean();
  if (!row) fail('PROSPECT_NOT_FOUND', 'Prospect not found.', 404);
  res.json({ prospect: hideInternalFields(row), nextStages: transitions[row.stage] });
}));

router.post('/', requirePermission('growth.manage'), h(async (req, res) => {
  const { type, idempotencyKey } = req.body;
  if (!prospectTypes.includes(type)) fail('PROSPECT_TYPE_INVALID', 'Choose a valid prospect type.');
  const key = commandKey(idempotencyKey);
  const data = readFields(req.body);
  const actor = req.admin._id;
  const hash = requestHash({ type, data });
  const filter = { createdBy: actor, createKey: key };
  let row;
  try {
    row = await GrowthProspect.findOneAndUpdate(filter, { $setOnInsert: {
      ...data, ...filter, type, dedupeKey: dedupe(type, data), createHash: hash,
      history: [{ actor, stage: 'NEW', reason: 'Prospect created', at: new Date(), key, hash }],
    } }, { upsert: true, new: true, runValidators: true }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    row = await GrowthProspect.findOne(filter).lean();
    if (!row) fail('PROSPECT_DUPLICATE', 'A prospect with this name and city already exists.', 409);
  }
  if (row.createHash !== hash) fail('PROSPECT_REQUEST_CHANGED', 'This request key has already been used.', 409);
  res.status(201).json({ prospect: hideInternalFields(row), nextStages: transitions[row.stage] });
}));

router.put('/:id', requirePermission('growth.manage'), h(async (req, res) => {
  const id = routeId(req);
  const { stage, revision, reason, idempotencyKey } = req.body;
  const key = commandKey(idempotencyKey);
  const data = readFields(req.body);
  const actor = req.admin._id;
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  if (!trimmedReason || trimmedReason.length > 500 || !Number.isInteger(revision)) {
    fail('PROSPECT_REVISION_REQUIRED', 'Enter a change reason and use the current revision.');
  }
  const hash = requestHash({ data, stage, revision, reason: trimmedReason });
  const current = await GrowthProspect.findById(id).lean();
  if (!current) fail('PROSPECT_NOT_FOUND', 'Prospect not found.', 404);
  function replay(record) {
    const prior = record?.history.find(entry => entry.key === key && String(entry.actor) === String(actor));
    if (!prior) return false;
    if (prior.hash !== hash) fail('PROSPECT_REQUEST_CHANGED', 'This request key has already been used.', 409);
    res.json({ prospect: hideInternalFields(record), nextStages: transitions[record.stage] });
    return true;
  }
  if (replay(current)) return;
  if (current.revision !== revision) fail('PROSPECT_CHANGED', 'Refresh the prospect before saving.', 409);
  if (stage !== current.stage && !transitions[current.stage].includes(stage)) {
    fail('PROSPECT_TRANSITION_INVALID', 'Choose a permitted next stage.', 409);
  }
  let changed;
  try {
    changed = await GrowthProspect.findOneAndUpdate({ _id: id, revision }, {
      $set: { ...data, stage, dedupeKey: dedupe(current.type, data) },
      $inc: { revision: 1 },
      $push: { history: { actor, stage, reason: trimmedReason, at: new Date(), key, hash } },
    }, { new: true, runValidators: true }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    fail('PROSPECT_DUPLICATE', 'A prospect with this name and city already exists.', 409);
  }
  if (!changed) {
    if (replay(await GrowthProspect.findById(id).lean())) return;
    fail('PROSPECT_CHANGED', 'Refresh the prospect before saving.', 409);
  }
  res.json({ prospect: hideInternalFields(changed), nextStages: transitions[changed.stage] });
}));

export default router;
