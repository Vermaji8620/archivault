import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';

export const DOCUMENT_STATUSES = ['Indexed', 'Processing', 'Failed', 'Queued'];
export const DOCUMENT_TYPES = ['PDF', 'DOCX', 'XLSX', 'PPTX', 'TXT'];

const documentSchema = new mongoose.Schema({
  workspaceId: { type: String, ref: 'ArchiVaultWorkspace', required: true, trim: true, index: true },
  // `key` is stable within a workspace; for documents it matches `id`.
  key: { type: String, required: true, trim: true },
  id: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true },
  type: { type: String, required: true, enum: DOCUMENT_TYPES },
  source: { type: String, required: true, trim: true, index: true },
  folder: { type: String, default: 'Unfiled', trim: true },
  indexed: { type: String, default: null },
  status: { type: String, enum: DOCUMENT_STATUSES, default: 'Queued', index: true },
  size: { type: String, default: null },
  pages: { type: Number, min: 0, default: null },
  chunks: { type: Number, min: 0, default: null },
  author: { type: String, default: null },
  tags: { type: [String], default: [] },
  excerpt: { type: String, default: null },
  originalName: { type: String, default: null, trim: true },
  mimeType: { type: String, default: null, trim: true },
  fileId: { type: String, default: null, trim: true },
  contentHash: { type: String, default: null, trim: true },
  // Extracted text is private and available only to trusted indexing/search code.
  content: { type: String, select: false, default: undefined },
  contentChunks: { type: [String], select: false, default: undefined },
  // Used only to upgrade records created by the original generic seed model.
  payload: { type: mongoose.Schema.Types.Mixed, select: false },
}, {
  timestamps: true,
  versionKey: false,
  minimize: false,
});

documentSchema.index({ workspaceId: 1, key: 1 }, { unique: true });
documentSchema.index({ workspaceId: 1, id: 1 }, { unique: true });
documentSchema.index({ workspaceId: 1, source: 1, status: 1 });
documentSchema.index({ workspaceId: 1, contentHash: 1 }, {
  unique: true,
  partialFilterExpression: { contentHash: { $type: 'string' } },
});

export const Document = mongoose.models.ArchiVaultDocument
  || mongoose.model('ArchiVaultDocument', documentSchema, COLLECTIONS.documents);
