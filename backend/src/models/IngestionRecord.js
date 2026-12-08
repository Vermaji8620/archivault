import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';
import { DOCUMENT_STATUSES } from './Document.js';

const ingestionRecordSchema = new mongoose.Schema({
  workspaceId: { type: String, ref: 'ArchiVaultWorkspace', required: true, trim: true, index: true },
  key: { type: String, required: true, trim: true },
  documentId: { type: String, required: true, trim: true, index: true },
  sourceId: { type: String, required: true, trim: true, index: true },
  status: { type: String, enum: DOCUMENT_STATUSES, default: 'Queued', index: true },
  updatedAt: { type: String, required: true },
  pages: { type: Number, min: 0, default: null },
  chunks: { type: Number, min: 0, default: null },
  error: { type: String, default: null },
  attempt: { type: Number, min: 1, default: 1 },
  statusHistory: {
    type: [{ status: { type: String, enum: DOCUMENT_STATUSES, required: true }, changedAt: { type: Date, required: true }, error: { type: String, default: null } }],
    default: [],
  },
  idempotencyKey: { type: String, default: null, trim: true },
  contentHash: { type: String, default: null, trim: true },
  // Used only to upgrade records created by the original generic seed model.
  payload: { type: mongoose.Schema.Types.Mixed, select: false },
}, {
  // `updatedAt` is part of the ingestion lifecycle record, so Mongoose's
  // automatic timestamp must not overwrite it.
  timestamps: false,
  versionKey: false,
  minimize: false,
});

ingestionRecordSchema.index({ workspaceId: 1, key: 1 }, { unique: true });
ingestionRecordSchema.index({ workspaceId: 1, idempotencyKey: 1 }, {
  unique: true,
  partialFilterExpression: { idempotencyKey: { $type: 'string' } },
});
ingestionRecordSchema.index({ workspaceId: 1, documentId: 1, updatedAt: -1 });
ingestionRecordSchema.index({ workspaceId: 1, sourceId: 1, status: 1 });

export const IngestionRecord = mongoose.models.ArchiVaultIngestionRecord
  || mongoose.model('ArchiVaultIngestionRecord', ingestionRecordSchema, COLLECTIONS.ingestionRecords);
