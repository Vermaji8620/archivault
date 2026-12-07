import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';
import { Document } from './Document.js';
import { IngestionRecord } from './IngestionRecord.js';
import { Source } from './Source.js';

const seedRecordSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, index: true },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
}, {
  timestamps: true,
  minimize: false,
  versionKey: false,
});

const structuredModels = new Map([
  [COLLECTIONS.documents, Document],
  [COLLECTIONS.sources, Source],
  [COLLECTIONS.ingestionRecords, IngestionRecord],
]);

export function modelFor(collectionName) {
  if (structuredModels.has(collectionName)) return structuredModels.get(collectionName);

  const modelName = `ArchiVault_${collectionName.replace(/[^a-zA-Z0-9]/g, '_')}`;
  return mongoose.models[modelName] || mongoose.model(modelName, seedRecordSchema, collectionName);
}

export function isStructuredCollection(collectionName) {
  return [COLLECTIONS.documents, COLLECTIONS.sources, COLLECTIONS.ingestionRecords].includes(collectionName);
}
