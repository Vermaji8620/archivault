import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';

export const SEARCH_EVENT_OUTCOMES = ['matched', 'no_match'];
export const SEARCH_DATE_FILTERS = ['any', '1y', '5y'];

const searchEventSchema = new mongoose.Schema({
  workspaceId: { type: String, ref: 'ArchiVaultWorkspace', required: true, trim: true, index: true },
  userId: { type: String, ref: 'ArchiVaultUser', required: true, trim: true, index: true },
  key: { type: String, required: true, trim: true },
  query: { type: String, required: true, trim: true, maxlength: 500 },
  sourceFilter: { type: String, default: 'all', trim: true, maxlength: 100 },
  dateFilter: { type: String, enum: SEARCH_DATE_FILTERS, default: 'any' },
  outcome: { type: String, enum: SEARCH_EVENT_OUTCOMES, required: true },
  resultCount: { type: Number, min: 0, required: true },
  createdAt: { type: Date, required: true, default: Date.now },
}, {
  timestamps: false,
  versionKey: false,
  minimize: false,
});

searchEventSchema.index({ workspaceId: 1, userId: 1, createdAt: -1 });
searchEventSchema.index({ workspaceId: 1, createdAt: -1 });
searchEventSchema.index({ workspaceId: 1, key: 1 }, { unique: true });

export const SearchEvent = mongoose.models.ArchiVaultSearchEvent
  || mongoose.model('ArchiVaultSearchEvent', searchEventSchema, COLLECTIONS.searchEvents);
