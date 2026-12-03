import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAdminAuth, requirePermission } from '../middleware/requireAdminAuth.js';
import { GrowthContent, contentChannels } from '../models/GrowthContent.js';
import { commandKey, requestHash, workflowError } from '../services/bookingWorkflow.service.js';
import { asyncHandler as h } from '../../customer/utils/http.js';

const router = Router();
const timezone = 'Asia/Kolkata';
const fail = (code, message, status) => { throw workflowError(code, message, status); };
const clean = ({ requestKey, requestHash: hash, createdBy, history, __v, ...item }) => ({
  ...item,
  history: history?.map(({ key, hash, ...entry }) => entry),
});
const textFields = { title: 140, caption: 2200, campaign: 140 };

function readPlan(body) {
  const { plannedDate, plannedTime = '', channel, status } = body || {};
  const date = new Date(`${plannedDate}T00:00:00Z`);
  if (typeof plannedDate !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(plannedDate) ||
    Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== plannedDate) {
    fail('INVALID_CONTENT_DATE', 'Use a valid calendar date (YYYY-MM-DD).');
  }
  if (typeof plannedTime !== 'string' || (plannedTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(plannedTime))) {
    fail('INVALID_CONTENT_TIME', 'Use 24-hour time (HH:mm).');
  }
  const plan = Object.fromEntries(Object.entries(textFields).map(([field, limit]) => {
    const value = typeof body[field] === 'string' ? body[field].trim() : '';
    if (value.length > limit) fail('CONTENT_FIELD_LIMIT', `${field} exceeds ${limit} characters.`);
    return [field, value];
  }));
  if (!plan.title || !contentChannels.includes(channel) || !['DRAFT', 'PLANNED'].includes(status)) {
    fail('CONTENT_DETAILS_REQUIRED', 'Enter a title and choose a channel and status.');
  }
  if (status === 'PLANNED' && (!plan.caption || !plannedTime)) {
    fail('CONTENT_PLANNING_DETAILS_REQUIRED', 'Add a caption and planned time before marking content planned.');
  }
  return { ...plan, plannedDate, plannedTime, channel, status };
}

const itemId = req => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) fail('CONTENT_NOT_FOUND', 'Content plan not found.', 404);
  return req.params.id;
};
router.use(requireAdminAuth, requirePermission('growth.read'));

router.get('/', h(async (req, res) => {
  const { month } = req.query;
  if (typeof month !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) fail('INVALID_MONTH', 'Choose a valid calendar month.');
  const rows = await GrowthContent.find({ plannedDate: { $gte: `${month}-01`, $lte: `${month}-31` } })
    .select('_id title campaign channel plannedDate plannedTime status').sort({ plannedDate: 1, plannedTime: 1, _id: 1 }).limit(501).lean();
  res.json({ items: rows.slice(0, 500), truncated: rows.length > 500, timezone, channels: contentChannels });
}));

router.get('/:id', h(async (req, res) => {
  const item = await GrowthContent.findById(itemId(req)).lean();
  if (!item) fail('CONTENT_NOT_FOUND', 'Content plan not found.', 404);
  res.json({ item: clean(item), timezone, channels: contentChannels });
}));

router.post('/', requirePermission('growth.manage'), h(async (req, res) => {
  const plan = readPlan(req.body);
  const key = commandKey(req.body.idempotencyKey);
  const hash = requestHash(plan);
  const actor = req.admin._id;
  const filter = { createdBy: actor, requestKey: key };
  let item;
  try {
    item = await GrowthContent.findOneAndUpdate(filter, { $setOnInsert: {
      ...filter, ...plan, requestHash: hash,
      history: [{ actor, at: new Date(), status: plan.status, key, hash }],
    } }, { upsert: true, new: true, runValidators: true }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    item = await GrowthContent.findOne(filter).lean();
    if (!item) throw error;
  }
  if (item.requestHash !== hash) fail('CONTENT_REQUEST_CHANGED', 'This request key is already associated with other content.', 409);
  res.status(201).json({ item: clean(item) });
}));

router.put('/:id', requirePermission('growth.manage'), h(async (req, res) => {
  const id = itemId(req);
  const plan = readPlan(req.body);
  const key = commandKey(req.body.idempotencyKey);
  const { revision } = req.body;
  if (!Number.isInteger(revision) || revision < 0) fail('CONTENT_REVISION_REQUIRED', 'Refresh this content plan before editing.');
  const actor = req.admin._id;
  const hash = requestHash({ plan, revision });
  const saved = await GrowthContent.findOneAndUpdate({ _id: id, revision, history: { $not: { $elemMatch: { key, actor } } } }, {
    $set: plan, $inc: { revision: 1 }, $push: { history: { actor, at: new Date(), status: plan.status, key, hash } },
  }, { new: true, runValidators: true }).lean();
  if (saved) return res.json({ item: clean(saved) });
  const current = await GrowthContent.findById(id).lean();
  if (!current) fail('CONTENT_NOT_FOUND', 'Content plan not found.', 404);
  const prior = current.history.find(entry => entry.key === key && String(entry.actor) === String(actor));
  if (prior?.hash === hash) return res.json({ item: clean(current) });
  fail('CONTENT_CHANGED', 'Refresh this content plan before saving.', 409);
}));
export default router;
