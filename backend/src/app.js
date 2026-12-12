import './config/env.js';
import { createHash, randomUUID } from 'node:crypto';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { OfficeParser } from 'officeparser';
import { connectDatabase } from './config/database.js';
import authRouter from './routes/auth.js';
import { requireAuth, requireTrustedMutationOrigin } from './middleware/requireAuth.js';
import { COLLECTIONS } from './models/collections.js';
import { DOCUMENT_TYPES, Document } from './models/Document.js';
import { IngestionRecord } from './models/IngestionRecord.js';
import { SOURCE_AUTH_TYPES, SOURCE_SCHEDULES, Source } from './models/Source.js';
import { SourceSyncEvent } from './models/SourceSyncEvent.js';
import { SEARCH_DATE_FILTERS, SearchEvent } from './models/SearchEvent.js';
import { modelFor } from './models/SeedRecord.js';
import workspaceDataRouter from './routes/workspaceData.js';

const app = express();
const MAX_INGESTION_TEXT_BYTES = 128 * 1024;
const MAX_INDEXED_TEXT_BYTES = 5 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 3 } });
const retryingDocuments = new Set();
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
app.use('/api', workspaceDataRouter);

const endpointCollections = [
  ['/api/source-labels', COLLECTIONS.sourceLabels],
  ['/api/folders', COLLECTIONS.folders],
  ['/api/collections', COLLECTIONS.documentCollections],
  ['/api/answers', COLLECTIONS.searchAnswers],
  ['/api/dashboard-summary', COLLECTIONS.dashboardSummary],
  ['/api/permissions', COLLECTIONS.permissions],
  ['/api/notifications', COLLECTIONS.notifications],
  ['/api/case-study', COLLECTIONS.caseStudy],
  ['/api/reference-config', COLLECTIONS.referenceConfig],
];

const structuredEndpoints = [
  { route: '/api/documents', collection: COLLECTIONS.documents, idField: 'id', filters: ['status', 'source'] },
  { route: '/api/sources', collection: COLLECTIONS.sources, idField: 'id', filters: ['status'] },
  { route: '/api/ingestion', collection: COLLECTIONS.ingestionRecords, idField: 'key', filters: ['status', 'sourceId', 'documentId'], keepKey: true },
];

function normalizeSearchText(value) {
  return String(value).toLocaleLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) || [];
}

function extractEvidenceExcerpt(passage, terms) {
  const text = passage.replace(/\s+/g, ' ').trim();
  const sentences = text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)?.map((sentence) => sentence.trim()).filter(Boolean) || [];
  const ranked = sentences.map((sentence, index) => ({
    sentence,
    index,
    score: terms.reduce((score, term) => score + (normalizeSearchText(sentence).includes(term) ? 1 : 0), 0),
  })).sort((a, b) => b.score - a.score || a.index - b.index);
  const excerpt = ranked[0]?.sentence || text;
  return excerpt;
}

function dateFilterCutoff(dateFilter) {
  if (dateFilter === 'any') return null;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (dateFilter === '1y' ? 365 : 365 * 5));
  return cutoff.toISOString().slice(0, 10);
}

function publicSearchEvent(event) {
  return {
    key: event.key,
    query: event.query,
    sourceFilter: event.sourceFilter,
    dateFilter: event.dateFilter,
    outcome: event.outcome,
    resultCount: event.resultCount,
    createdAt: event.createdAt,
  };
}

app.get('/api/search/chunks', async (req, res, next) => {
  try {
    await connectDatabase();
    const documents = await Document.find({ workspaceId: req.user.workspaceId, status: 'Indexed' })
      .select('chunks -_id')
      .lean();
    const countsComplete = documents.every((document) => Number.isInteger(document.chunks) && document.chunks >= 0);
    const indexedChunks = countsComplete
      ? documents.reduce((total, document) => total + document.chunks, 0)
      : null;
    return res.json({ data: { indexedChunks } });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/search', async (req, res, next) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const useReferenceAnswer = req.body?.useReferenceAnswer === true;
    const sourceFilter = typeof req.body?.source === 'string' ? req.body.source.trim() : 'all';
    const dateFilter = typeof req.body?.dateRange === 'string' ? req.body.dateRange : 'any';
    if (!query || query.length > 500) return res.status(400).json({ error: 'Enter a search up to 500 characters.' });
    if (!sourceFilter || sourceFilter.length > 100 || /[\u0000-\u001f]/.test(sourceFilter)) {
      return res.status(400).json({ error: 'Choose a valid data source filter.' });
    }
    if (!SEARCH_DATE_FILTERS.includes(dateFilter)) return res.status(400).json({ error: 'Choose a supported date filter.' });

    const terms = [...new Set(normalizeSearchText(query))];
    if (!terms.length) return res.status(400).json({ error: 'Enter a search containing letters or numbers.' });

    await connectDatabase();
    const criteria = { workspaceId: req.user.workspaceId, status: 'Indexed' };
    if (sourceFilter !== 'all') criteria.source = sourceFilter;
    const cutoff = dateFilterCutoff(dateFilter);
    if (cutoff) criteria.indexed = { $gte: cutoff };

    const [documents, sourceRecords, totalDocuments] = await Promise.all([
      Document.find(criteria).select('id name type source folder indexed author size excerpt +content +contentChunks').lean(),
      Source.find({ workspaceId: req.user.workspaceId }).select('id name').lean(),
      Document.countDocuments({ workspaceId: req.user.workspaceId }),
    ]);
    const sourceNames = new Map(sourceRecords.map((source) => [source.id, source.name]));
    let matches = [];
    let searchedPassages = 0;

    for (const document of documents) {
      let passages;
      if (Array.isArray(document.contentChunks) && document.contentChunks.some((chunk) => typeof chunk === 'string' && chunk.trim())) {
        passages = document.contentChunks.filter((chunk) => typeof chunk === 'string' && chunk.trim());
      } else if (typeof document.content === 'string' && document.content.trim()) {
        passages = splitContentIntoChunks(document.content);
      } else if (typeof document.excerpt === 'string' && document.excerpt.trim()) {
        passages = [document.excerpt.trim()];
      } else {
        passages = [];
      }

      searchedPassages += passages.length;
      passages.forEach((passage, index) => {
        const passageTerms = new Set(normalizeSearchText(passage));
        const matchedTerms = terms.filter((term) => passageTerms.has(term));
        if (!matchedTerms.length) return;

        matches.push({
          relevance: Math.round((matchedTerms.length / terms.length) * 100),
          documentId: document.id,
          name: document.name,
          type: document.type,
          source: document.source,
          sourceName: sourceNames.get(document.source) || document.source,
          folder: document.folder,
          indexed: document.indexed,
          author: document.author,
          size: document.size,
          passage,
          location: passages.length > 1 ? `Passage ${index + 1}` : 'Stored excerpt',
          passageIndex: index,
        });
      });
    }

    if (useReferenceAnswer) {
      const answerRecords = await modelFor(COLLECTIONS.searchAnswers)
        .find({ workspaceId: req.user.workspaceId })
        .select('payload')
        .lean();
      const referenceAnswer = answerRecords
        .map((record) => record.payload)
        .find((answer) => String(answer?.q ?? '').trim().toLocaleLowerCase() === query.toLocaleLowerCase());
      const citations = Array.isArray(referenceAnswer?.citations) ? referenceAnswer.citations : [];
      const documentIds = [...new Set(citations.map((citation) => String(citation.docId ?? '')).filter(Boolean))];
      if (documentIds.length) {
        const fallbackCriteria = { workspaceId: req.user.workspaceId, status: 'Indexed', id: { $in: documentIds } };
        if (sourceFilter !== 'all') fallbackCriteria.source = sourceFilter;
        if (cutoff) fallbackCriteria.indexed = { $gte: cutoff };
        const fallbackDocuments = await Document.find(fallbackCriteria)
          .select('id name type source folder indexed author size')
          .lean();
        const documentsById = new Map(fallbackDocuments.map((document) => [document.id, document]));
        matches = citations.flatMap((citation, citationIndex) => {
          const document = documentsById.get(String(citation.docId));
          if (!document) return [];
          return [{
            relevance: citation.relevance ?? 0,
            documentId: document.id,
            name: document.name,
            type: document.type,
            source: document.source,
            sourceName: sourceNames.get(document.source) || document.source,
            folder: document.folder,
            indexed: document.indexed,
            author: document.author,
            size: document.size,
            passage: citation.passage,
            location: citation.location || 'Stored excerpt',
            passageIndex: citationIndex,
          }];
        });
      }
    }

    const totalMatches = matches.length;
    const citedDocumentIds = new Set();
    const passages = matches.flatMap((match) => {
      if (citedDocumentIds.has(match.documentId)) return [];
      citedDocumentIds.add(match.documentId);
      const { passageIndex: _passageIndex, ...passage } = match;
      return [passage];
    });
    const matchedDocuments = passages.length;
    const answerExcerpts = passages.map((passage, passageIndex) => ({
      text: extractEvidenceExcerpt(passage.passage, terms),
      passageIndex,
    }));
    const createdAt = new Date();
    const searchEvent = await SearchEvent.create({
      workspaceId: req.user.workspaceId,
      userId: req.user.id,
      key: `search-${randomUUID()}`,
      query,
      sourceFilter,
      dateFilter,
      outcome: totalMatches ? 'matched' : 'no_match',
      resultCount: totalMatches,
      createdAt,
    });

    return res.json({
      data: {
        query,
        passages,
        answer: { excerpts: answerExcerpts },
        totalMatches,
        matchedDocuments,
        searchedPassages,
        totalDocuments,
        recentSearch: publicSearchEvent(searchEvent),
      },
    });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/recent-searches', async (req, res, next) => {
  try {
    await connectDatabase();
    const records = await SearchEvent.find({ workspaceId: req.user.workspaceId, userId: req.user.id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(10)
      .lean();
    return res.json({ data: records.map(publicSearchEvent), count: records.length });
  } catch (error) {
    return next(error);
  }
});

function publicStructuredRecord(record, keepKey = false) {
  const data = { ...record };
  delete data._id;
  delete data.__v;
  delete data.createdAt;
  delete data.payload;
  delete data.auth;
  delete data.content;
  delete data.contentChunks;
  if (Object.hasOwn(data, 'fileId')) data.hasStoredFile = Boolean(data.fileId);
  delete data.fileId;
  delete data.contentHash;
  delete data.idempotencyKey;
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
  if (bytes < 1_000) return `${bytes} B`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1_000))} KB`;
}

function fileBucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'archivault_files' });
}

function recordStatus(ingestion, status, error = null) {
  const changedAt = new Date();
  ingestion.status = status;
  ingestion.error = error;
  ingestion.updatedAt = changedAt.toISOString();
  ingestion.statusHistory.push({ status, changedAt, error });
}

async function storeFile(buffer, filename, metadata) {
  const bucket = fileBucket();
  const stream = bucket.openUploadStream(filename, { metadata });
  await new Promise((resolve, reject) => {
    stream.once('error', reject);
    stream.once('finish', resolve);
    stream.end(buffer);
  });
  return stream.id.toString();
}

async function readStoredFile(fileId) {
  const bucket = fileBucket();
  const chunks = [];
  await new Promise((resolve, reject) => {
    const stream = bucket.openDownloadStream(new mongoose.Types.ObjectId(fileId));
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.once('error', reject);
    stream.once('end', resolve);
  });
  return Buffer.concat(chunks);
}

async function extractText(buffer, type) {
  if (type === 'TXT') {
    if (buffer.length > MAX_INGESTION_TEXT_BYTES) throw new Error('Text files must be 128 KB or smaller.');
    if (buffer.includes(0)) throw new Error('The TXT file contains binary data and cannot be indexed as text.');
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/\r\n?/g, '\n').trim();
  }
  if (type === 'PDF' && buffer.subarray(0, 5).toString() !== '%PDF-') throw new Error('The file contents do not match a PDF.');
  if (['DOCX', 'PPTX', 'XLSX'].includes(type) && buffer.subarray(0, 2).toString() !== 'PK') throw new Error('The file contents do not match a valid Office document.');
  const ast = await OfficeParser.parseOffice(buffer, {
    extractAttachments: false,
    includeRawContent: false,
    decompressionLimits: {
      maxUncompressedBytes: 256 * 1024 * 1024,
      maxZipEntries: 10_000,
      maxTableCells: 500_000,
      maxXmlElements: 1_000_000,
    },
    pdfParserConfig: {
      separateProcess: true,
      processMemoryMb: 512,
      maxTimeMs: 5_000,
      maxTextItems: 500_000,
      maxOperators: 1_000_000,
    },
  });
  const detected = String(ast.type || '').toUpperCase();
  if (detected !== type) throw new Error(`The file could not be read as ${type}.`);
  const partialWarnings = (ast.warnings || []).filter((warning) => [
    'PDF_CONTENT_LIMIT_EXCEEDED', 'TABLE_CELL_LIMIT_EXCEEDED', 'CONTENT_PART_NOT_READ',
    'ALT_CHUNK_NOT_READ', 'REPEATED_CONTENT_LIMIT_EXCEEDED',
  ].includes(String(warning.code)));
  if (partialWarnings.length) throw new Error(`The file exceeded a safe extraction limit: ${partialWarnings[0].message}`);
  const renderedText = await ast.to('text');
  const text = String(renderedText.value || '').replace(/\r\n?/g, '\n').trim();
  if (!text) throw new Error('No readable text was found. Scanned or image-only files need OCR before they can be indexed.');
  if (Buffer.byteLength(text, 'utf8') > MAX_INDEXED_TEXT_BYTES) throw new Error('The extracted text exceeds the 5 MB indexing limit.');
  return text;
}

async function processIngestion(document, ingestion, buffer) {
  recordStatus(ingestion, 'Processing');
  document.status = 'Processing';
  document.excerpt = 'Extracting text and preparing searchable passages.';
  await Promise.all([document.save(), ingestion.save()]);
  try {
    const content = await extractText(buffer, document.type);
    if (!content) throw new Error('The file contains no readable text.');
    const contentChunks = splitContentIntoChunks(content);
    if (!contentChunks.length) throw new Error('No searchable text passages could be created.');
    document.status = 'Indexed';
    document.indexed = new Date().toISOString().slice(0, 10);
    document.pages = null;
    document.chunks = contentChunks.length;
    document.excerpt = content.slice(0, 500);
    document.content = content;
    document.contentChunks = contentChunks;
    ingestion.pages = null;
    ingestion.chunks = contentChunks.length;
    recordStatus(ingestion, 'Indexed');
  } catch (error) {
    const reason = error instanceof Error ? error.message.slice(0, 500) : 'The file could not be extracted.';
    document.status = 'Failed';
    document.excerpt = reason;
    document.content = undefined;
    document.contentChunks = undefined;
    ingestion.pages = null;
    ingestion.chunks = 0;
    recordStatus(ingestion, 'Failed', reason);
  }
  await Promise.all([document.save(), ingestion.save()]);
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

async function findWorkspaceSource(req) {
  return Source.findOne({ workspaceId: req.user.workspaceId, key: req.params.id });
}

function sourceMutationResponse(source, event = null) {
  return {
    data: {
      source: publicStructuredRecord(source.toObject()),
      ...(event ? { event: publicStructuredRecord(event.toObject(), true) } : {}),
    },
  };
}

app.patch('/api/sources/:id/schedule', async (req, res, next) => {
  try {
    const schedule = req.body?.schedule;
    if (!SOURCE_SCHEDULES.includes(schedule)) return res.status(400).json({ error: 'Choose a supported sync schedule.' });
    await connectDatabase();
    const source = await findWorkspaceSource(req);
    if (!source) return res.status(404).json({ error: 'Data source not found.' });
    source.schedule = schedule;
    await source.save();
    return res.json(sourceMutationResponse(source));
  } catch (error) {
    return next(error);
  }
});

app.post('/api/sources/:id/connect', async (req, res, next) => {
  try {
    await connectDatabase();
    const source = await findWorkspaceSource(req);
    if (!source) return res.status(404).json({ error: 'Data source not found.' });
    if (source.status === 'syncing') return res.status(409).json({ error: 'Disconnect or finish the current sync before reconnecting.' });

    if (source.id === 'fileserver') {
      const path = typeof req.body?.path === 'string' ? req.body.path.trim() : '';
      const authType = req.body?.authType;
      if (!path || path.length > 512) return res.status(400).json({ error: 'Enter a share path up to 512 characters.' });
      if (!SOURCE_AUTH_TYPES.includes(authType)) return res.status(400).json({ error: 'Choose a supported authentication type.' });
      source.path = path;
      source.locations = [path];
      source.authType = authType;
    }

    // This records a simulated state only; no provider API or credentials are used.
    source.status = 'connected';
    source.syncProgress = 0;
    source.isDemo = true;
    await source.save();
    return res.json(sourceMutationResponse(source));
  } catch (error) {
    return next(error);
  }
});

app.post('/api/sources/:id/disconnect', async (req, res, next) => {
  try {
    await connectDatabase();
    const source = await findWorkspaceSource(req);
    if (!source) return res.status(404).json({ error: 'Data source not found.' });
    const now = new Date();
    await SourceSyncEvent.updateMany(
      { workspaceId: req.user.workspaceId, sourceId: source.id, status: 'running' },
      { $set: { status: 'cancelled', completedAt: now } },
    );
    source.status = 'disconnected';
    source.syncProgress = 0;
    source.isDemo = true;
    await source.save();
    return res.json(sourceMutationResponse(source));
  } catch (error) {
    return next(error);
  }
});

app.post('/api/sources/:id/sync', async (req, res, next) => {
  try {
    await connectDatabase();
    const source = await findWorkspaceSource(req);
    if (!source) return res.status(404).json({ error: 'Data source not found.' });
    if (source.status === 'disconnected') return res.status(409).json({ error: 'Connect this source before starting a sync.' });

    let event = await SourceSyncEvent.findOne({ workspaceId: req.user.workspaceId, sourceId: source.id, status: 'running' })
      .sort({ startedAt: -1 });
    if (!event) {
      const now = new Date();
      event = await SourceSyncEvent.create({
        workspaceId: req.user.workspaceId,
        key: `sync-${randomUUID()}`,
        sourceId: source.id,
        status: 'running',
        progress: source.status === 'syncing' ? source.syncProgress : 0,
        simulated: true,
        startedAt: now,
        completedAt: null,
        documentsProcessed: null,
      });
    }

    source.status = 'syncing';
    source.syncProgress = event.progress;
    source.isDemo = true;
    await source.save();
    return res.json(sourceMutationResponse(source, event));
  } catch (error) {
    if (error?.code === 11000) {
      try {
        await connectDatabase();
        const source = await findWorkspaceSource(req);
        const event = source && await SourceSyncEvent.findOne({ workspaceId: req.user.workspaceId, sourceId: source.id, status: 'running' }).sort({ startedAt: -1 });
        if (source && event) {
          source.status = 'syncing';
          source.syncProgress = event.progress;
          source.isDemo = true;
          await source.save();
          return res.json(sourceMutationResponse(source, event));
        }
      } catch (recoveryError) {
        return next(recoveryError);
      }
    }
    return next(error);
  }
});

app.patch('/api/sources/:id/sync-progress', async (req, res, next) => {
  try {
    const progress = req.body?.progress;
    if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
      return res.status(400).json({ error: 'Sync progress must be a whole number from 0 to 100.' });
    }
    await connectDatabase();
    const source = await findWorkspaceSource(req);
    if (!source) return res.status(404).json({ error: 'Data source not found.' });
    if (source.status !== 'syncing') return res.status(409).json({ error: 'This source is not currently syncing.' });
    const event = await SourceSyncEvent.findOne({ workspaceId: req.user.workspaceId, sourceId: source.id, status: 'running' })
      .sort({ startedAt: -1 });
    if (!event) return res.status(409).json({ error: 'The active sync record is unavailable. Start the sync again.' });
    if (progress < event.progress) return res.status(400).json({ error: 'Sync progress cannot move backwards.' });

    const now = new Date();
    event.progress = progress;
    source.syncProgress = progress;
    source.isDemo = true;
    if (progress === 100) {
      event.status = 'completed';
      event.completedAt = now;
      source.status = 'connected';
      source.lastSync = now.toISOString();
    }
    await Promise.all([event.save(), source.save()]);
    return res.json(sourceMutationResponse(source, event));
  } catch (error) {
    return next(error);
  }
});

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

// Original uploads are stored in MongoDB GridFS before any text extraction.
app.post('/api/ingestion', (req, res, next) => {
  upload.single('file')(req, res, (error) => {
    if (error) {
      error.statusCode = error instanceof multer.MulterError ? 400 : error.statusCode;
      return next(error);
    }
    return createIngestion(req, res, next);
  });
});

async function assignDocumentToFolderAndCollection(document, collection, folder) {
  const previousFolder = document.folder;
  const previousDocumentIds = Array.isArray(collection.payload?.documentIds) ? collection.payload.documentIds : [];
  const wasMember = previousDocumentIds.includes(document.id);
  try {
    if (document.folder !== folder) {
      document.folder = folder;
      await document.save();
    }
    if (!wasMember) {
      const documentIds = [...new Set([...previousDocumentIds, document.id])];
      collection.payload = { ...(collection.payload || {}), documentIds, count: documentIds.length };
      await collection.save();
    } else if (collection.payload?.count !== previousDocumentIds.length) {
      collection.payload = { ...(collection.payload || {}), documentIds: previousDocumentIds, count: previousDocumentIds.length };
      await collection.save();
    }
  } catch (error) {
    if (document.folder !== previousFolder) {
      try { document.folder = previousFolder; await document.save(); } catch { /* retain the original error */ }
    }
    if (!wasMember) {
      try {
        const Collection = modelFor(COLLECTIONS.documentCollections);
        const currentCollection = await Collection.findOne({ workspaceId: collection.workspaceId, key: collection.key });
        if (currentCollection) {
          const documentIds = (Array.isArray(currentCollection.payload?.documentIds) ? currentCollection.payload.documentIds : []).filter((id) => id !== document.id);
          currentCollection.payload = { ...(currentCollection.payload || {}), documentIds, count: documentIds.length };
          await currentCollection.save();
        }
      } catch { /* retain the original error */ }
    }
    throw error;
  }
}

async function createIngestion(req, res, next) {
  let storedFileId;
  let createdDocumentId;
  let createdIngestionKey;
  let assignedCollectionKey;
  try {
    await connectDatabase();
    const file = req.file;
    const originalName = file?.originalname?.split(/[\\/]/).pop()?.trim() || '';
    const name = originalName.replace(/\.[^.]+$/, '').trim();
    const type = originalName.split('.').pop()?.toUpperCase() || '';
    const folder = typeof req.body?.folder === 'string' && req.body.folder.trim() ? req.body.folder.trim() : 'Engagements';
    const collectionKey = typeof req.body?.collection === 'string' ? req.body.collection.trim() : '';
    const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    if (!file) return res.status(400).json({ error: 'Choose a file to upload.' });
    if (!name || name.length > 180) return res.status(400).json({ error: 'A document name up to 180 characters is required.' });
    if (!DOCUMENT_TYPES.includes(type)) return res.status(400).json({ error: 'This file type is not supported.' });
    if (folder.length > 120) return res.status(400).json({ error: 'Folder names must be 120 characters or fewer.' });
    if (!collectionKey || collectionKey.length > 120) return res.status(400).json({ error: 'Choose a valid collection.' });
    if (idempotencyKey.length > 120) return res.status(400).json({ error: 'The upload request key is invalid.' });
    if (type === 'TXT' && file.size > MAX_INGESTION_TEXT_BYTES) return res.status(400).json({ error: 'Text files must be 128 KB or smaller.' });

    const workspaceId = req.user.workspaceId;
    const Folder = modelFor(COLLECTIONS.folders);
    const Collection = modelFor(COLLECTIONS.documentCollections);
    const [folderRecord, collectionRecord] = await Promise.all([
      Folder.findOne({ workspaceId, 'payload.name': folder }),
      Collection.findOne({ workspaceId, key: collectionKey }),
    ]);
    if (!folderRecord) return res.status(400).json({ error: 'The selected folder does not exist in this workspace.' });
    if (!collectionRecord) return res.status(400).json({ error: 'The selected collection does not exist in this workspace.' });
    const contentHash = createHash('sha256').update(file.buffer).digest('hex');
    if (idempotencyKey) {
      const prior = await IngestionRecord.findOne({ workspaceId, idempotencyKey });
      if (prior) {
        if (prior.contentHash && prior.contentHash !== contentHash) return res.status(409).json({ error: 'This upload request key was already used for a different file.' });
        const priorDocument = await Document.findOne({ workspaceId, key: prior.documentId });
        if (priorDocument) {
          if (priorDocument.status === 'Failed') return res.status(422).json({ error: prior.error || priorDocument.excerpt || 'This file previously failed indexing.' });
          await assignDocumentToFolderAndCollection(priorDocument, collectionRecord, folder);
          return res.status(200).json({ data: { document: publicStructuredRecord(priorDocument.toObject()), ingestion: publicStructuredRecord(prior.toObject(), true), duplicate: true } });
        }
      }
    }
    const duplicate = await Document.findOne({ workspaceId, contentHash });
    if (duplicate) {
      if (duplicate.status === 'Failed') return res.status(422).json({ error: duplicate.excerpt || 'This file previously failed indexing.' });
      await assignDocumentToFolderAndCollection(duplicate, collectionRecord, folder);
      const prior = await IngestionRecord.findOne({ workspaceId, documentId: duplicate.id }).sort({ updatedAt: -1 });
      return res.status(200).json({ data: { document: publicStructuredRecord(duplicate.toObject()), ingestion: prior ? publicStructuredRecord(prior.toObject(), true) : null, duplicate: true } });
    }

    const id = `upload-${randomUUID()}`;
    createdDocumentId = id;
    storedFileId = await storeFile(file.buffer, originalName, { workspaceId, contentHash, mimeType: file.mimetype, type });
    const document = await Document.create({
      workspaceId, key: id, id, name, type, source: 'upload', folder, indexed: null,
      status: 'Queued', size: formatFileSize(file.size), pages: null, chunks: 0,
      author: req.user?.name || 'Workspace member', tags: ['recent'], excerpt: 'Waiting for text extraction.',
      originalName, mimeType: file.mimetype || null, fileId: storedFileId, contentHash,
    });
    let ingestion;
    try {
      createdIngestionKey = `ingest-${id}`;
      const now = new Date();
      ingestion = await IngestionRecord.create({
        workspaceId, key: createdIngestionKey, documentId: id, sourceId: 'upload',
        status: 'Queued', updatedAt: now.toISOString(), pages: null, chunks: 0,
        attempt: 1, idempotencyKey: idempotencyKey || null, contentHash,
        statusHistory: [{ status: 'Queued', changedAt: now, error: null }],
      });
    } catch (error) { throw error; }
    assignedCollectionKey = collectionRecord.key;
    await assignDocumentToFolderAndCollection(document, collectionRecord, folder);
    await processIngestion(document, ingestion, file.buffer);
    if (ingestion.status === 'Failed') {
      return res.status(422).json({ error: ingestion.error || 'The file could not be indexed.' });
    }
    return res.status(201).json({ data: { document: publicStructuredRecord(document.toObject()), ingestion: publicStructuredRecord(ingestion.toObject(), true), duplicate: false } });
  } catch (error) {
    if (assignedCollectionKey) {
      try {
        const Collection = modelFor(COLLECTIONS.documentCollections);
        const collection = await Collection.findOne({ workspaceId: req.user.workspaceId, key: assignedCollectionKey });
        if (collection) {
          const documentIds = (Array.isArray(collection.payload?.documentIds) ? collection.payload.documentIds : []).filter((id) => id !== createdDocumentId);
          collection.payload = { ...(collection.payload || {}), documentIds, count: documentIds.length };
          await collection.save();
        }
      } catch { /* retain the original error */ }
    }
    if (createdIngestionKey) {
      try { await IngestionRecord.deleteOne({ workspaceId: req.user.workspaceId, key: createdIngestionKey }); } catch { /* retain the original error */ }
    }
    if (createdDocumentId) {
      try { await Document.deleteOne({ workspaceId: req.user.workspaceId, key: createdDocumentId }); } catch { /* retain the original error */ }
    }
    if (storedFileId) {
      try { await fileBucket().delete(new mongoose.Types.ObjectId(storedFileId)); } catch { /* retain the original error */ }
    }
    if (error?.code === 11000 && req.file) {
      const hash = createHash('sha256').update(req.file.buffer).digest('hex');
      const duplicate = await Document.findOne({ workspaceId: req.user.workspaceId, contentHash: hash });
      if (duplicate && duplicate.status !== 'Failed') {
        try {
          const Collection = modelFor(COLLECTIONS.documentCollections);
          const collection = await Collection.findOne({ workspaceId: req.user.workspaceId, key: req.body?.collection });
          if (!collection) return res.status(400).json({ error: 'The selected collection no longer exists in this workspace.' });
          await assignDocumentToFolderAndCollection(duplicate, collection, typeof req.body?.folder === 'string' ? req.body.folder.trim() : 'Engagements');
          return res.status(200).json({ data: { document: publicStructuredRecord(duplicate.toObject()), ingestion: null, duplicate: true } });
        } catch (assignmentError) { return next(assignmentError); }
      }
    }
    return next(error);
  }
}

app.post('/api/documents/:id/retry', async (req, res, next) => {
  const lockKey = `${req.user.workspaceId}:${req.params.id}`;
  if (retryingDocuments.has(lockKey)) return res.status(409).json({ error: 'This document is already being retried.' });
  retryingDocuments.add(lockKey);
  try {
    await connectDatabase();
    const document = await Document.findOne({ workspaceId: req.user.workspaceId, key: req.params.id });
    if (!document) return res.status(404).json({ error: 'Document not found.' });
    if (!document.fileId) return res.status(409).json({ error: 'The original file is unavailable, so this upload cannot be retried.' });
    if (document.status !== 'Failed') return res.status(409).json({ error: 'Only failed uploads can be retried.' });
    const ingestion = await IngestionRecord.findOne({ workspaceId: req.user.workspaceId, documentId: document.id }).sort({ updatedAt: -1 });
    if (!ingestion) return res.status(404).json({ error: 'Ingestion record not found.' });
    const buffer = await readStoredFile(document.fileId);
    ingestion.attempt += 1;
    await processIngestion(document, ingestion, buffer);
    return res.json({ data: { document: publicStructuredRecord(document.toObject()), ingestion: publicStructuredRecord(ingestion.toObject(), true) } });
  } catch (error) {
    return next(error);
  } finally {
    retryingDocuments.delete(lockKey);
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
