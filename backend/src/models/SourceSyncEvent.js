import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';

export const SOURCE_SYNC_EVENT_STATUSES = ['running', 'completed', 'cancelled', 'failed'];

const sourceSyncEventSchema = new mongoose.Schema({
  workspaceId: { type: String, ref: 'ArchiVaultWorkspace', required: true, trim: true, index: true },
  key: { type: String, required: true, trim: true },
  sourceId: { type: String, required: true, trim: true, index: true },
  status: { type: String, required: true, enum: SOURCE_SYNC_EVENT_STATUSES, default: 'running', index: true },
  progress: { type: Number, min: 0, max: 100, default: 0 },
  simulated: { type: Boolean, required: true, default: true },
  startedAt: { type: Date, required: true },
  completedAt: { type: Date, default: null },
  error: { type: String, default: null },
  // Simulated runs do not claim to have processed provider documents.
  documentsProcessed: { type: Number, min: 0, default: null },
}, {
  timestamps: true,
  versionKey: false,
  minimize: false,
});

sourceSyncEventSchema.index({ workspaceId: 1, key: 1 }, { unique: true });
sourceSyncEventSchema.index({ workspaceId: 1, sourceId: 1, startedAt: -1 });
sourceSyncEventSchema.index({ workspaceId: 1, sourceId: 1 }, {
  unique: true,
  partialFilterExpression: { status: 'running' },
});

export const SourceSyncEvent = mongoose.models.ArchiVaultSourceSyncEvent
  || mongoose.model('ArchiVaultSourceSyncEvent', sourceSyncEventSchema, COLLECTIONS.sourceSyncEvents);
