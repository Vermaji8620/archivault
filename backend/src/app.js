import './config/env.js';
import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { connectDatabase } from './config/database.js';
import authRouter from './routes/auth.js';
import { requireAuth, requireTrustedMutationOrigin } from './middleware/requireAuth.js';
import { COLLECTIONS } from './models/collections.js';
import { DOCUMENT_TYPES, Document } from './models/Document.js';
import { IngestionRecord } from './models/IngestionRecord.js';
import { modelFor } from './models/SeedRecord.js';

const app = express();
const MAX_INGESTION_TEXT_BYTES = 128 * 1024;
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
  delete data.content;
  delete data.contentChunks;
  if (!keepKey) {
    delete data.key;
    delete data.updatedAt;
  }
  return data;
}

function splitContentIntoChunks(content) {
  const chunks = [];
  let start = 0;
  while (start < content.length) {
    let end = Math.min(start + 1200, content.length);
    if (end < content.length) {
      const boundary = content.lastIndexOf(' ', end);
      if (boundary > start + 600) end = boundary;
    }
    const chunk = content.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    start = end;
    while (/\s/.test(content[start] || '') && start < content.length) start += 1;
  }
  return chunks;
}

function formatFileSize(bytes) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1_000))} KB`;
}

for (const { route, collection, idField, filters, keepKey = false } of structuredEndpoints) {
  app.get(route, async (req, res, next) => {
    try {
      await connectDatabase();
      const Model = modelFor(collection);
      const criteria = { workspaceId: req.user.workspaceId, ...Object.fromEntries(filters
        .filter((field) => typeof req.query[field] === 'string' && req.query[field].length > 0)
        .map((field) => [field, req.query[field]])) };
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
      const record = await Model.findOne({ workspaceId: req.user.workspaceId, [idField === 'id' ? 'key' : idField]: req.params[idField] }).lean();
      if (!record) return res.status(404).json({ error: 'Record not found' });
      res.json({ data: publicStructuredRecord(record, keepKey) });
    } catch (error) {
      next(error);
    }
  });
}

app.patch('/api/documents/:id/archive', async (req, res, next) => {
  try {
    if (typeof req.body?.archived !== 'boolean') {
      return res.status(400).json({ error: 'The archived value must be true or false.' });
    }
    await connectDatabase();
    const document = await Document.findOne({ workspaceId: req.user.workspaceId, key: req.params.id });
    if (!document) return res.status(404).json({ error: 'Document not found.' });

    const tags = new Set(document.tags);
    if (req.body.archived) tags.add('archived');
    else tags.delete('archived');
    document.tags = [...tags];
    await document.save();
    return res.json({ data: publicStructuredRecord(document.toObject()) });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/workspace', async (req, res, next) => {
  try {
    await connectDatabase();
    const Workspace = modelFor(COLLECTIONS.workspace);
    const record = await Workspace.findOne({ key: req.user.workspaceId }).lean();
    if (!record) return res.status(404).json({ error: 'Workspace not found' });
    return res.json({ data: publicStructuredRecord(record) });
  } catch (error) {
    return next(error);
  }
});

// Uploads are stored in the workspace database. Plain text is indexed in this
// sample workflow; other recognized formats are saved as failed jobs until an
// extractor is configured for them.
app.post('/api/ingestion', async (req, res, next) => {
  let document;
  let ingestion;
  try {
    await connectDatabase();

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const originalName = typeof body.name === 'string' ? body.name.split(/[\\/]/).pop().trim() : '';
    const name = originalName.replace(/\.[^.]+$/, '').trim();
    const type = typeof body.type === 'string' ? body.type.toUpperCase() : '';
    const folder = typeof body.folder === 'string' && body.folder.trim() ? body.folder.trim() : 'Engagements';
    const sizeBytes = Number(body.sizeBytes);
    const content = typeof body.content === 'string' ? body.content : '';

    if (!name || name.length > 180) return res.status(400).json({ error: 'A document name up to 180 characters is required.' });
    if (!DOCUMENT_TYPES.includes(type)) return res.status(400).json({ error: 'This file type is not supported.' });
    if (folder.length > 120) return res.status(400).json({ error: 'Folder names must be 120 characters or fewer.' });
    if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 0 || sizeBytes > 100 * 1024 * 1024) {
      return res.status(400).json({ error: 'The document size is invalid or exceeds 100 MB.' });
    }
    const textTooLarge = type === 'TXT'
      && (sizeBytes > MAX_INGESTION_TEXT_BYTES || Buffer.byteLength(content, 'utf8') > MAX_INGESTION_TEXT_BYTES);

    const id = `upload-${randomUUID()}`;
    const now = new Date().toISOString();
    const statusMessage = type !== 'TXT'
      ? 'Only plain-text files can be extracted in this sample workflow; no file content was stored.'
      : textTooLarge
        ? 'Text files must be 128 KB or smaller for this sample workflow.'
        : !content.trim()
        ? 'The text file is empty, so it could not be indexed.'
        : null;

    document = await Document.create({
      workspaceId: req.user.workspaceId,
      key: id,
      id,
      name,
      type,
      source: 'upload',
      folder,
      indexed: null,
      status: 'Queued',
      size: formatFileSize(sizeBytes),
      pages: 0,
      chunks: 0,
      author: req.user?.name || 'Workspace member',
      tags: ['recent'],
      excerpt: statusMessage || 'Waiting for text extraction.',
    });

    try {
      ingestion = await IngestionRecord.create({
        workspaceId: req.user.workspaceId,
        key: `ingest-${id}`,
        documentId: id,
        sourceId: 'upload',
        status: 'Queued',
        updatedAt: now,
        pages: 0,
        chunks: 0,
        error: null,
      });
    } catch (error) {
      await Document.deleteOne({ key: id });
      throw error;
    }

    try {
      document.status = 'Processing';
      ingestion.status = 'Processing';
      ingestion.updatedAt = new Date().toISOString();
      await Promise.all([document.save(), ingestion.save()]);

      if (statusMessage) {
        document.status = 'Failed';
        document.excerpt = statusMessage;
        ingestion.status = 'Failed';
        ingestion.error = statusMessage;
        ingestion.updatedAt = new Date().toISOString();
      } else {
        const normalizedContent = content.replace(/\r\n?/g, '\n').trim();
        const contentChunks = splitContentIntoChunks(normalizedContent);
        document.status = 'Indexed';
        document.indexed = new Date().toISOString().slice(0, 10);
        document.pages = 1;
        document.chunks = contentChunks.length;
        document.excerpt = normalizedContent.slice(0, 500);
        document.content = normalizedContent;
        document.contentChunks = contentChunks;
        ingestion.status = 'Indexed';
        ingestion.pages = 1;
        ingestion.chunks = contentChunks.length;
        ingestion.error = null;
        ingestion.updatedAt = new Date().toISOString();
      }

      await Promise.all([document.save(), ingestion.save()]);
    } catch (error) {
      const failure = 'Indexing could not be completed. Please retry this upload.';
      document.status = 'Failed';
      document.excerpt = failure;
      document.content = undefined;
      document.contentChunks = undefined;
      ingestion.status = 'Failed';
      ingestion.error = failure;
      ingestion.updatedAt = new Date().toISOString();
      try {
        await Promise.all([document.save(), ingestion.save()]);
      } catch {
        return next(error);
      }
    }
    return res.status(201).json({
      data: {
        document: publicStructuredRecord(document.toObject()),
        ingestion: publicStructuredRecord(ingestion.toObject(), true),
      },
    });
  } catch (error) {
    return next(error);
  }
});

for (const [route, collection] of endpointCollections) {
  app.get(route, async (req, res, next) => {
    try {
      await connectDatabase();
      const Model = modelFor(collection);
      const records = await Model.find({ workspaceId: req.user.workspaceId }, { _id: 0, key: 1, payload: 1 }).sort({ key: 1 }).lean();
      res.json({ data: records.map((record) => record.payload), count: records.length });
    } catch (error) {
      next(error);
    }
  });
}

app.use((req, res) => res.status(404).json({ error: 'Route not found', path: req.path }));

app.use((error, _req, res, _next) => {
  const status = Number(error.statusCode || error.status) || (error.message?.includes('CORS') ? 403 : 503);
  const message = status === 503
    ? 'Backend dependency unavailable. Check the database connection and try again.'
    : error.message;
  if (process.env.NODE_ENV !== 'production') console.error(error);
  res.status(status).json({ error: message });
});

export default app;
