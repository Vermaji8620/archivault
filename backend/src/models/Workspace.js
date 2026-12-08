import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';

const workspaceSchema = new mongoose.Schema({
  // Stable tenant identifier shared by users and workspace-owned records.
  key: { type: String, required: true, trim: true },
  id: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  plan: { type: String, default: null },
  region: { type: String, default: null },
  created: { type: String, default: null },
}, {
  timestamps: true,
  versionKey: false,
  minimize: false,
});

workspaceSchema.index({ key: 1 }, { unique: true });
workspaceSchema.index({ id: 1 }, { unique: true });

export const Workspace = mongoose.models.ArchiVaultWorkspace
  || mongoose.model('ArchiVaultWorkspace', workspaceSchema, COLLECTIONS.workspace);
