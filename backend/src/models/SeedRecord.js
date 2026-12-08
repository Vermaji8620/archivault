import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';
import { Document } from './Document.js';
import { IngestionRecord } from './IngestionRecord.js';
import { Source } from './Source.js';
import { SourceSyncEvent } from './SourceSyncEvent.js';
import { SearchEvent } from './SearchEvent.js';
import { Workspace } from './Workspace.js';

const seedRecordSchema = new mongoose.Schema({
  key: { type: String, required: true, trim: true },
  workspaceId: { type: String, ref: 'ArchiVaultWorkspace', required: true, trim: true, index: true },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
}, {
  timestamps: true,
  minimize: false,
  versionKey: false,
});
seedRecordSchema.index({ workspaceId: 1, key: 1 }, { unique: true });

const structuredModels = new Map([
  [COLLECTIONS.workspace, Workspace],
  [COLLECTIONS.documents, Document],
  [COLLECTIONS.sources, Source],
  [COLLECTIONS.sourceSyncEvents, SourceSyncEvent],
  [COLLECTIONS.searchEvents, SearchEvent],
  [COLLECTIONS.ingestionRecords, IngestionRecord],
]);

export function modelFor(collectionName) {
  if (structuredModels.has(collectionName)) return structuredModels.get(collectionName);

  const modelName = `ArchiVault_${collectionName.replace(/[^a-zA-Z0-9]/g, '_')}`;
  return mongoose.models[modelName] || mongoose.model(modelName, seedRecordSchema, collectionName);
}

export function isStructuredCollection(collectionName) {
  return [COLLECTIONS.workspace, COLLECTIONS.documents, COLLECTIONS.sources, COLLECTIONS.ingestionRecords, COLLECTIONS.searchEvents].includes(collectionName);
}
