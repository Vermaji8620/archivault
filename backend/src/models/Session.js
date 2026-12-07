import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'ArchiVaultUser', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true, expires: 0 },
}, {
  collection: 'sessions',
  timestamps: true,
  versionKey: false,
});

export const Session = mongoose.models.ArchiVaultSession
  || mongoose.model('ArchiVaultSession', sessionSchema, 'sessions');
