import mongoose from 'mongoose';

export const USER_ROLES = ['admin', 'editor', 'viewer'];
const ROLE_ALIASES = new Map([['admin', 'admin'], ['editor', 'editor'], ['viewer', 'viewer'], ['reviewer', 'editor'], ['member', 'viewer']]);
export const STORED_USER_ROLES = [...ROLE_ALIASES.keys()];

export function normalizeUserRole(role) {
  return ROLE_ALIASES.get(role) || null;
}

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
  title: { type: String, default: '', trim: true, maxlength: 120 },
  timezone: { type: String, default: 'America/New_York', trim: true, maxlength: 80 },
  team: { type: String, default: 'Knowledge Management', trim: true, maxlength: 120 },
  // Roles describe the member; workspace ownership controls data visibility.
  workspaceId: { type: String, ref: 'ArchiVaultWorkspace', required: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: STORED_USER_ROLES, default: 'editor', index: true },
  isActive: { type: Boolean, default: true, index: true },
  lastLoginAt: { type: Date, default: null },
}, {
  collection: 'users',
  timestamps: true,
  versionKey: false,
});

export const User = mongoose.models.ArchiVaultUser
  || mongoose.model('ArchiVaultUser', userSchema, 'users');

export function toPublicUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    role: normalizeUserRole(user.role) || 'viewer',
    title: user.title || '',
    timezone: user.timezone || 'America/New_York',
    team: user.team || 'Knowledge Management',
    workspaceId: user.workspaceId,
  };
}
