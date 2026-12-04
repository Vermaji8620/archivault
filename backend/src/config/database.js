import mongoose from 'mongoose';

const GLOBAL_KEY = '__archivault_mongoose_connection__';

function state() {
  if (!globalThis[GLOBAL_KEY]) {
    globalThis[GLOBAL_KEY] = { connection: null, promise: null };
  }
  return globalThis[GLOBAL_KEY];
}

/** Reuse one Mongo connection/promise across local requests and Vercel invocations. */
export async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    const error = new Error('MONGODB_URI is missing. Set it in backend/.env.local or the deployment environment.');
    error.statusCode = 503;
    throw error;
  }

  const cached = state();
  if (mongoose.connection.readyState === 1) {
    cached.connection = mongoose.connection;
    return cached.connection;
  }
  if (mongoose.connection.readyState === 2 && cached.promise) return cached.promise;

  // A prior connection may have dropped after its initial promise resolved.
  // Clear that settled promise so the next request can establish a fresh socket.
  cached.promise = null;
  cached.connection = null;

  mongoose.set('bufferCommands', false);
  cached.promise = mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    connectTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
    maxPoolSize: 10,
    minPoolSize: 0,
    autoIndex: process.env.NODE_ENV !== 'production',
  }).then((instance) => {
    cached.connection = instance.connection;
    return cached.connection;
  }).catch((error) => {
    cached.promise = null;
    cached.connection = null;
    throw error;
  });

  return cached.promise;
}

export async function closeDatabase() {
  const cached = state();
  cached.promise = null;
  cached.connection = null;
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
