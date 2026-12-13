import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { requireExternalAuth, requireAccountType } from '../external/middleware/requireExternalAuth.js';
import { requireAdminAuth, requireAnyPermission, requirePermission } from '../admin/middleware/requireAdminAuth.js';
import { CAMPAIGN, TERMS_VERSION, BENEFITS, WeddingOfferCampaign, WeddingOfferRegistration, ready } from './models.js';

export const publicOffersRoutes = Router();
export const customerOffersRoutes = Router();
export const adminOffersRoutes = Router();
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const text = (value, min = 1) => typeof value === 'string' && value.trim().length >= min && value.trim().length <= 4000;
const bad = (res, message) => res.status(400).json({ error: 'INVALID_OFFER_REQUEST', message });
const audit = (req, action, details) => ({ action, at: new Date(), actor: req.admin?._id || req.externalUser._id, ...details });
const receipt = doc => doc ? ({ code: doc.code, status: doc.status, revision: doc.revision, createdAt: doc.createdAt, termsVersion: doc.termsVersion, verifiedAt: doc.verification?.at || null, reward: doc.reward ? { ...doc.reward, actor: undefined } : null }) : null;
async function campaign() {
  await ready();
  const existing = await WeddingOfferCampaign.findOne({ key: CAMPAIGN });
  if (existing) return existing;
  try { return await WeddingOfferCampaign.findOneAndUpdate({ key: CAMPAIGN }, { $setOnInsert: { key: CAMPAIGN, registrationOpen: true } }, { upsert: true, new: true }); }
  catch (error) { if (error.code !== 11000) throw error; return WeddingOfferCampaign.findOne({ key: CAMPAIGN }); }
}
publicOffersRoutes.get('/campaign', wrap(async (req, res) => {
  const current = await campaign();
  res.set('Cache-Control', 'no-store').json({ campaign: CAMPAIGN, termsVersion: TERMS_VERSION, registrationOpen: current.registrationOpen, benefits: BENEFITS, office: '448, Michael Nagar, Madhyamgram, Kolkata, West Bengal – 700133, India', termsUrl: 'https://starvnt.com/offers#campaign-terms', redemption: 'OFFICE_ONLY' });
}));
customerOffersRoutes.use(requireExternalAuth, requireAccountType('CUSTOMER'), (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
customerOffersRoutes.get('/', wrap(async (req, res) => {
  await ready();
  res.json({ registration: receipt(await WeddingOfferRegistration.findOne({ campaign: CAMPAIGN, customer: req.externalUser._id })) });
}));
customerOffersRoutes.post('/register', wrap(async (req, res) => {
  if (Object.keys(req.body).some(key => !['acceptedTerms', 'termsVersion'].includes(key))) return bad(res, 'Only your signed-in Customer account may register.');
  if (req.body.acceptedTerms !== true || req.body.termsVersion !== TERMS_VERSION) return bad(res, 'Accept the current campaign conditions before registering.');
  const current = await campaign();
  const filter = { campaign: CAMPAIGN, customer: req.externalUser._id };
  const existing = await WeddingOfferRegistration.findOne(filter);
  if (existing) return res.json({ registration: receipt(existing), replay: true });
  if (!current.registrationOpen) return res.status(409).json({ error: 'REGISTRATION_PAUSED', message: 'New registrations are currently paused. Existing Coupon IDs remain available.' });
  try {
    const registration = await WeddingOfferRegistration.create({ ...filter, code: `SV-WED-${randomBytes(8).toString('hex').toUpperCase()}`, termsVersion: TERMS_VERSION, termsAcceptedAt: new Date(), audit: [audit(req, 'REGISTERED', { termsVersion: TERMS_VERSION })] });
    return res.status(201).json({ registration: receipt(registration) });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const registration = await WeddingOfferRegistration.findOne(filter);
    if (!registration) throw error;
    return res.json({ registration: receipt(registration), replay: true });
  }
}));
adminOffersRoutes.use(requireAdminAuth, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
adminOffersRoutes.get('/', requireAnyPermission('financeCoupons.read', 'financeCoupons.manage'), wrap(async (req, res) => {
  const current = await campaign();
  const filter = { campaign: CAMPAIGN };
  if (req.query.code) filter.code = String(req.query.code).trim().toUpperCase().slice(0, 50);
  const page = Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
  const [items, total] = await Promise.all([WeddingOfferRegistration.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 25).limit(25).populate('customer', 'fullName email').lean(), WeddingOfferRegistration.countDocuments(filter)]);
  res.json({ items, total, page, campaign: current, benefits: BENEFITS });
}));
adminOffersRoutes.patch('/campaign', requirePermission('financeCoupons.manage'), wrap(async (req, res) => {
  if (typeof req.body.registrationOpen !== 'boolean' || !Number.isInteger(req.body.revision) || !text(req.body.reason, 5)) return bad(res, 'Provide the current revision, registration setting and reason.');
  await campaign();
  const result = await WeddingOfferCampaign.findOneAndUpdate({ key: CAMPAIGN, revision: req.body.revision }, { $set: { registrationOpen: req.body.registrationOpen }, $inc: { revision: 1 }, $push: { audit: audit(req, 'REGISTRATION_SETTING', { reason: req.body.reason.trim(), registrationOpen: req.body.registrationOpen }) } }, { new: true });
  if (!result) return res.status(409).json({ error: 'STALE_REVISION', message: 'Refresh before changing the campaign.' });
  res.json({ campaign: result });
}));
adminOffersRoutes.post('/:code/verify', requirePermission('financeCoupons.manage'), wrap(async (req, res) => {
  if (req.body.officeVisitConfirmed !== true || req.body.identityConfirmed !== true || !text(req.body.notes, 5) || !Number.isInteger(req.body.revision)) return bad(res, 'Confirm the physical office visit and identity, then record verification notes.');
  const verification = { at: new Date(), actor: req.admin._id, officeVisitConfirmed: true, identityConfirmed: true, notes: req.body.notes.trim() };
  const result = await WeddingOfferRegistration.findOneAndUpdate({ campaign: CAMPAIGN, code: req.params.code.toUpperCase(), status: 'REGISTERED', revision: req.body.revision }, { $set: { status: 'VERIFIED', verification }, $inc: { revision: 1 }, $push: { audit: audit(req, 'OFFICE_VERIFIED', { notes: verification.notes }) } }, { new: true });
  if (!result) return res.status(409).json({ error: 'STATE_CONFLICT', message: 'Coupon missing, already verified or changed. Refresh before retrying.' });
  res.json({ registration: result });
}));
export function validateReward(body) {
  if (!BENEFITS.some(b => b.id === body.benefit) || body.eligibilityConfirmed !== true || !text(body.serviceScope, 10) || !text(body.conditions, 10) || !text(body.reason, 5) || !Number.isInteger(body.revision)) return 'Choose an eligible benefit and record its exact service scope, written conditions and approval reason.';
  if (!body.validUntil || !Number.isFinite(Date.parse(body.validUntil)) || Date.parse(body.validUntil) <= Date.now()) return 'Record a future reward validity date.';
  if (['package', 'lucky-coupon'].includes(body.benefit) && (typeof body.discountPercent !== 'number' || !Number.isFinite(body.discountPercent) || body.discountPercent <= 0 || body.discountPercent > (body.benefit === 'package' ? 50 : 100) || (body.benefit === 'package' && body.discountPercent < 30))) return 'Package discounts must be 30–50%; Lucky Coupon discounts must be greater than zero and at most 100% on specified services.';
  if (body.benefit === 'honeymoon' && !['Digha', 'Puri', 'Darjeeling'].includes(body.destination)) return 'Choose Digha, Puri or Darjeeling and record itinerary inclusions in the conditions.';
  if (body.benefit === 'emi' && (!text(body.provider, 2) || !text(body.approvalReference, 3))) return 'EMI requires the actual financing provider and verified approval reference; record fees, interest and schedule in the conditions.';
  return null;
}
adminOffersRoutes.post('/:code/redeem', requirePermission('financeCoupons.manage'), wrap(async (req, res) => {
  const error = validateReward(req.body);
  if (error) return bad(res, error);
  const b = req.body;
  const reward = { benefit: b.benefit, name: BENEFITS.find(item => item.id === b.benefit).name, serviceScope: b.serviceScope.trim(), conditions: b.conditions.trim(), validUntil: new Date(b.validUntil), at: new Date(), actor: req.admin._id };
  if (['package', 'lucky-coupon'].includes(b.benefit)) reward.discountPercent = b.discountPercent;
  if (b.benefit === 'honeymoon') reward.destination = b.destination;
  if (b.benefit === 'emi') Object.assign(reward, { provider: b.provider.trim(), approvalReference: b.approvalReference.trim() });
  const result = await WeddingOfferRegistration.findOneAndUpdate({ campaign: CAMPAIGN, code: req.params.code.toUpperCase(), status: 'VERIFIED', revision: b.revision }, { $set: { status: 'REDEEMED', reward }, $inc: { revision: 1 }, $push: { audit: audit(req, 'REDEEMED', { reason: b.reason.trim(), reward }) } }, { new: true });
  if (!result) return res.status(409).json({ error: 'STATE_CONFLICT', message: 'Office verification is required. Coupon may already be redeemed or changed; refresh before retrying.' });
  res.json({ registration: result });
}));
