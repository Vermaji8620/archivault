import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';

export const SOURCE_STATUSES = ['connected', 'syncing', 'disconnected'];

const sourceSchema = new mongoose.Schema({
  // `key` is the stable seed/upsert key; for sources it matches `id`.
  key: { type: String, required: true, unique: true, trim: true },
  id: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true },
  api: { type: String, default: null },
  description: { type: String, default: '' },
  status: { type: String, enum: SOURCE_STATUSES, default: 'disconnected', index: true },
  lastSync: { type: String, default: null },
  documentCount: { type: Number, min: 0, default: 0 },
  syncProgress: { type: Number, min: 0, max: 100, default: 0 },
  schedule: { type: String, default: null },
  locations: { type: [String], default: [] },
  isDemo: { type: Boolean, default: false },
  path: { type: String, default: null },
  // Keep reference metadata out of API responses; live credentials belong in
  // deployment secrets and are not stored in this field.
  auth: { type: String, select: false, default: undefined },
  // Used only to upgrade records created by the original generic seed model.
  payload: { type: mongoose.Schema.Types.Mixed, select: false },
}, {
  timestamps: true,
  versionKey: false,
  minimize: false,
});

export const Source = mongoose.models.ArchiVaultSource
  || mongoose.model('ArchiVaultSource', sourceSchema, COLLECTIONS.sources);
