import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';
import { DOCUMENT_STATUSES } from './Document.js';

const ingestionRecordSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, trim: true },
  documentId: { type: String, required: true, trim: true, index: true },
  sourceId: { type: String, required: true, trim: true, index: true },
  status: { type: String, enum: DOCUMENT_STATUSES, default: 'Queued', index: true },
  updatedAt: { type: String, required: true },
  pages: { type: Number, min: 0, default: null },
  chunks: { type: Number, min: 0, default: null },
  error: { type: String, default: null },
  // Used only to upgrade records created by the original generic seed model.
  payload: { type: mongoose.Schema.Types.Mixed, select: false },
}, {
  // `updatedAt` is part of the ingestion lifecycle record, so Mongoose's
  // automatic timestamp must not overwrite it.
  timestamps: false,
  versionKey: false,
  minimize: false,
});

ingestionRecordSchema.index({ documentId: 1, updatedAt: -1 });
ingestionRecordSchema.index({ sourceId: 1, status: 1 });

export const IngestionRecord = mongoose.models.ArchiVaultIngestionRecord
  || mongoose.model('ArchiVaultIngestionRecord', ingestionRecordSchema, COLLECTIONS.ingestionRecords);
