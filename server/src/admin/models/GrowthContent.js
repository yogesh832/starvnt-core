import mongoose from 'mongoose';
import { adminConn } from '../../db/index.js';

const { Schema } = mongoose;
export const contentChannels = ['Instagram', 'Facebook', 'YouTube', 'WhatsApp', 'Email', 'Blog'];
const content = new Schema({
  title: { type: String, required: true, maxlength: 140 },
  caption: { type: String, default: '', maxlength: 2200 },
  campaign: { type: String, default: '', maxlength: 140 },
  channel: { type: String, required: true, enum: contentChannels },
  plannedDate: { type: String, required: true },
  plannedTime: { type: String, default: '' },
  status: { type: String, required: true, enum: ['DRAFT', 'PLANNED'] },
  revision: { type: Number, default: 0 },
  createdBy: { type: Schema.Types.ObjectId, required: true, immutable: true },
  requestKey: { type: String, required: true, immutable: true },
  requestHash: { type: String, required: true, immutable: true },
  history: [new Schema({
    at: Date, actor: Schema.Types.ObjectId, status: String, key: String, hash: String,
  }, { _id: false })],
}, { timestamps: true });
content.index({ plannedDate: 1, plannedTime: 1 });
content.index({ createdBy: 1, requestKey: 1 }, { unique: true });

export const GrowthContent = adminConn.model('GrowthContent', content);
