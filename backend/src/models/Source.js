import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';

export const SOURCE_STATUSES = ['connected', 'syncing', 'disconnected'];
export const SOURCE_SCHEDULES = ['Every hour', 'Nightly', 'Weekly'];
export const SOURCE_AUTH_TYPES = ['service-account', 'kerberos'];

const sourceSchema = new mongoose.Schema({
  workspaceId: { type: String, ref: 'ArchiVaultWorkspace', required: true, trim: true, index: true },
  // `key` is stable within a workspace; for sources it matches `id`.
  key: { type: String, required: true, trim: true },
  id: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true },
  api: { type: String, default: null },
  description: { type: String, default: '' },
  status: { type: String, enum: SOURCE_STATUSES, default: 'disconnected', index: true },
  lastSync: { type: String, default: null },
  documentCount: { type: Number, min: 0, default: 0 },
  syncProgress: { type: Number, min: 0, max: 100, default: 0 },
  schedule: { type: String, enum: SOURCE_SCHEDULES, default: null },
  locations: { type: [String], default: [] },
  isDemo: { type: Boolean, default: false },
  path: { type: String, default: null },
  authType: { type: String, enum: SOURCE_AUTH_TYPES, default: null },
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

sourceSchema.index({ workspaceId: 1, key: 1 }, { unique: true });
sourceSchema.index({ workspaceId: 1, id: 1 }, { unique: true });

export const Source = mongoose.models.ArchiVaultSource
  || mongoose.model('ArchiVaultSource', sourceSchema, COLLECTIONS.sources);
