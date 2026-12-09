import mongoose from 'mongoose';
import { COLLECTIONS } from './collections.js';
import { STORED_USER_ROLES } from './User.js';

const workspaceInvitationSchema = new mongoose.Schema({
  workspaceId: { type: String, ref: 'ArchiVaultWorkspace', required: true, trim: true, index: true },
  key: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  team: { type: String, default: 'Strategy', trim: true, maxlength: 120 },
  role: { type: String, enum: STORED_USER_ROLES, default: 'viewer' },
  status: { type: String, enum: ['pending', 'revoked'], default: 'pending', index: true },
  invitedBy: { type: String, required: true, trim: true },
}, {
  timestamps: true,
  versionKey: false,
  minimize: false,
});

workspaceInvitationSchema.index({ workspaceId: 1, key: 1 }, { unique: true });
workspaceInvitationSchema.index({ workspaceId: 1, email: 1 }, {
  unique: true,
  partialFilterExpression: { status: 'pending' },
});

export const WorkspaceInvitation = mongoose.models.ArchiVaultWorkspaceInvitation
  || mongoose.model('ArchiVaultWorkspaceInvitation', workspaceInvitationSchema, COLLECTIONS.workspaceInvitations);
