import mongoose from 'mongoose';
import { externalConn } from '../db/index.js';
const { Schema } = mongoose;
export const CAMPAIGN = 'starvnt-grand-wedding';
export const TERMS_VERSION = '2026-12-13';
export const BENEFITS = [
  { id: 'photography', name: 'Free Pre & Post Wedding Shoot' },
  { id: 'package', name: '30%–50% OFF eligible wedding packages' },
  { id: 'decor', name: 'Complimentary Grand Entrance & Stage Décor' },
  { id: 'honeymoon', name: 'Couple Honeymoon Package: Digha / Puri / Darjeeling' },
  { id: 'lucky-coupon', name: 'Lucky Coupon: up to 100% OFF selected services' },
  { id: 'emi', name: 'Easy EMI on eligible bookings' },
];
const campaignSchema = new Schema({
  key: { type: String, unique: true, required: true },
  registrationOpen: { type: Boolean, default: true },
  revision: { type: Number, default: 0 },
  audit: { type: [Schema.Types.Mixed], default: [] },
}, { timestamps: true });
const registrationSchema = new Schema({
  campaign: { type: String, required: true },
  customer: { type: Schema.Types.ObjectId, ref: 'ExternalUser', required: true },
  code: { type: String, required: true, unique: true },
  status: { type: String, enum: ['REGISTERED', 'VERIFIED', 'REDEEMED'], default: 'REGISTERED' },
  revision: { type: Number, default: 0 },
  termsVersion: { type: String, required: true },
  termsAcceptedAt: { type: Date, required: true },
  verification: { type: Schema.Types.Mixed, default: null },
  reward: { type: Schema.Types.Mixed, default: null },
  audit: { type: [Schema.Types.Mixed], default: [] },
}, { timestamps: true });
registrationSchema.index({ campaign: 1, customer: 1 }, { unique: true });
registrationSchema.index({ campaign: 1, createdAt: -1 });
export const WeddingOfferCampaign = externalConn.model('WeddingOfferCampaign', campaignSchema);
export const WeddingOfferRegistration = externalConn.model('WeddingOfferRegistration', registrationSchema);
let initialized;
export function ready() {
  if (!initialized) initialized = Promise.all([WeddingOfferCampaign.init(), WeddingOfferRegistration.init()]).catch(error => { initialized = null; throw error; });
  return initialized;
}
