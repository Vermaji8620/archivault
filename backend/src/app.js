import './config/env.js';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { connectDatabase } from './config/database.js';
import authRouter from './routes/auth.js';
import { requireAuth, requireTrustedMutationOrigin } from './middleware/requireAuth.js';
import { COLLECTIONS } from './models/collections.js';
import { modelFor } from './models/SeedRecord.js';

const app = express();
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:3000')
  .split(',').map((origin) => origin.trim()).filter(Boolean);

app.disable('x-powered-by');
if (process.env.VERCEL === '1' || process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
}));
app.use(express.json({ limit: '1mb' }));
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

app.get('/api/health/live', (_req, res) => res.json({ ok: true, service: 'archivault-backend' }));

app.get(['/api/health', '/api'], async (_req, res, next) => {
  try {
    await connectDatabase();
    await mongoose.connection.db.admin().ping();
    res.json({ ok: true, database: 'connected' });
  } catch (error) {
    next(error);
  }
});

app.use('/api/auth', authRouter);

// Health checks and the explicit authentication endpoints above are public.
// All data APIs and future mutation routes require an active account.
app.use('/api', requireAuth);
app.use('/api', requireTrustedMutationOrigin(allowedOrigins));

const endpointCollections = [
  ['/api/source-labels', COLLECTIONS.sourceLabels],
  ['/api/folders', COLLECTIONS.folders],
  ['/api/collections', COLLECTIONS.documentCollections],
  ['/api/answers', COLLECTIONS.searchAnswers],
  ['/api/recent-searches', COLLECTIONS.recentSearches],
  ['/api/dashboard-summary', COLLECTIONS.dashboardSummary],
  ['/api/team', COLLECTIONS.teamMembers],
  ['/api/permissions', COLLECTIONS.permissions],
  ['/api/activity', COLLECTIONS.activity],
  ['/api/notifications', COLLECTIONS.notifications],
  ['/api/workspace', COLLECTIONS.workspace],
  ['/api/profile', COLLECTIONS.appProfile],
  ['/api/case-study', COLLECTIONS.caseStudy],
  ['/api/reference-config', COLLECTIONS.referenceConfig],
  ['/api/settings', COLLECTIONS.settings],
  ['/api/analytics', COLLECTIONS.analytics],
];

const structuredEndpoints = [
  { route: '/api/documents', collection: COLLECTIONS.documents, idField: 'id', filters: ['status', 'source'] },
  { route: '/api/sources', collection: COLLECTIONS.sources, idField: 'id', filters: ['status'] },
  { route: '/api/ingestion', collection: COLLECTIONS.ingestionRecords, idField: 'key', filters: ['status', 'sourceId', 'documentId'], keepKey: true },
];

function publicStructuredRecord(record, keepKey = false) {
  const data = { ...record };
  delete data._id;
  delete data.__v;
  delete data.createdAt;
  delete data.payload;
  delete data.auth;
  if (!keepKey) {
    delete data.key;
    delete data.updatedAt;
  }
  return data;
}

for (const { route, collection, idField, filters, keepKey = false } of structuredEndpoints) {
  app.get(route, async (req, res, next) => {
    try {
      await connectDatabase();
      const Model = modelFor(collection);
      const criteria = Object.fromEntries(filters
        .filter((field) => typeof req.query[field] === 'string' && req.query[field].length > 0)
        .map((field) => [field, req.query[field]]));
      const [records, count] = await Promise.all([
        Model.find(criteria).sort({ key: 1 }).lean(),
        Model.countDocuments(criteria),
      ]);
      res.json({ data: records.map((record) => publicStructuredRecord(record, keepKey)), count });
    } catch (error) {
      next(error);
    }
  });

  app.get(`${route}/:${idField}`, async (req, res, next) => {
    try {
      await connectDatabase();
      const Model = modelFor(collection);
      const record = await Model.findOne({ [idField === 'id' ? 'key' : idField]: req.params[idField] }).lean();
      if (!record) return res.status(404).json({ error: 'Record not found' });
      res.json({ data: publicStructuredRecord(record, keepKey) });
    } catch (error) {
      next(error);
    }
  });
}

for (const [route, collection] of endpointCollections) {
  app.get(route, async (_req, res, next) => {
    try {
      await connectDatabase();
      const Model = modelFor(collection);
      const records = await Model.find({}, { _id: 0, key: 1, payload: 1 }).sort({ key: 1 }).lean();
      res.json({ data: records.map((record) => record.payload), count: records.length });
    } catch (error) {
      next(error);
    }
  });
}

app.use((req, res) => res.status(404).json({ error: 'Route not found', path: req.path }));

app.use((error, _req, res, _next) => {
  const status = Number(error.statusCode) || (error.message?.includes('CORS') ? 403 : 503);
  const message = status === 503
    ? 'Backend dependency unavailable. Check the database connection and try again.'
    : error.message;
  if (process.env.NODE_ENV !== 'production') console.error(error);
  res.status(status).json({ error: message });
});

export default app;
