import mongoose from 'mongoose';

const seedRecordSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, index: true },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
}, {
  timestamps: true,
  minimize: false,
  versionKey: false,
});

export function modelFor(collectionName) {
  const modelName = `ArchiVault_${collectionName.replace(/[^a-zA-Z0-9]/g, '_')}`;
  return mongoose.models[modelName] || mongoose.model(modelName, seedRecordSchema, collectionName);
}
