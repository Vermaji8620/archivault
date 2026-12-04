import './config/env.js';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { connectDatabase } from './config/database.js';
import { COLLECTIONS } from './models/collections.js';
import { modelFor } from './models/SeedRecord.js';

const app = express();
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:3000')
  .split(',').map((origin) => origin.trim()).filter(Boolean);

app.disable('x-powered-by');
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
}));
app.use(express.json({ limit: '1mb' }));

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

const endpointCollections = [
  ['/api/documents', COLLECTIONS.documents],
  ['/api/ingestion', COLLECTIONS.ingestionRecords],
  ['/api/sources', COLLECTIONS.sources],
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
  const message = status === 503 ? 'Backend dependency unavailable. Check the database connection and try again.' : error.message;
  if (process.env.NODE_ENV !== 'production') console.error(error);
  res.status(status).json({ error: message });
});

export default app;
