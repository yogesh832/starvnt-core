import mongoose from 'mongoose';
import { adminConn } from '../../db/index.js';

const { Schema } = mongoose;
export const prospectTypes = ['vendor', 'venue', 'corporate', 'promoter', 'creator'];
export const prospectStages = ['NEW', 'CONTACTED', 'QUALIFIED', 'HANDED_OFF', 'CLOSED'];

const history = new Schema({
  actor: { type: Schema.Types.ObjectId, required: true },
  stage: { type: String, enum: prospectStages, required: true },
  reason: { type: String, required: true },
  at: { type: Date, required: true },
  key: { type: String, required: true },
  hash: { type: String, required: true },
}, { _id: false });

const prospect = new Schema({
  type: { type: String, enum: prospectTypes, required: true, immutable: true },
  dedupeKey: { type: String, required: true, unique: true },
  name: { type: String, required: true, maxlength: 140 },
  city: { type: String, required: true, maxlength: 100 },
  specialty: { type: String, maxlength: 160, default: '' },
  contact: { type: String, maxlength: 140, default: '' },
  email: { type: String, maxlength: 254, default: '' },
  source: { type: String, maxlength: 140, default: '' },
  notes: { type: String, maxlength: 1500, default: '' },
  nextFollowUpAt: { type: Date, default: null },
  stage: { type: String, enum: prospectStages, default: 'NEW' },
  revision: { type: Number, default: 0 },
  createdBy: { type: Schema.Types.ObjectId, required: true, immutable: true },
  createKey: { type: String, required: true, immutable: true },
  createHash: { type: String, required: true, immutable: true },
  history: [history],
}, { timestamps: true });
prospect.index({ type: 1, updatedAt: -1, _id: -1 });
prospect.index({ createdBy: 1, createKey: 1 }, { unique: true });

export const GrowthProspect = adminConn.model('GrowthProspect', prospect);
