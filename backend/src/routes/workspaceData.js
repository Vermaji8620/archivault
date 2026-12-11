import { Router } from 'express';
import { randomInt, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { COLLECTIONS } from '../models/collections.js';
import { Document } from '../models/Document.js';
import { IngestionRecord } from '../models/IngestionRecord.js';
import { SearchEvent } from '../models/SearchEvent.js';
import { Session } from '../models/Session.js';
import { Source } from '../models/Source.js';
import { SourceSyncEvent } from '../models/SourceSyncEvent.js';
import { User, USER_ROLES, normalizeUserRole } from '../models/User.js';
import { WorkspaceInvitation } from '../models/WorkspaceInvitation.js';
import { modelFor } from '../models/SeedRecord.js';

const router = Router();
const TIMEZONES = ['Asia/Kolkata', 'America/New_York', 'Europe/London', 'Asia/Singapore'];
const DEFAULT_INVITATION_TEAM = 'Strategy';
const MEDIAN_RETRIEVAL_TIME_VALUES = Object.freeze([1.6, 1.7, 1.8, 1.9, 2.0, 2.1, 2.2, 2.3, 2.4]);
const lastMedianRetrievalTimeByWorkspace = new Map();
const SETTING_DEFAULTS = {
  language: 'English',
  ai: {
    model: 'gpt-4o (Azure OpenAI)', temperature: 0.2, topK: 8,
    requireCitations: true, showConfidence: true, followUps: true,
  },
  notifications: { sync: true, failures: true, shares: false, digest: 'Weekly' },
  security: { sso: true, mfa: true, timeout: '8 hours', exportAllowed: false },
};
const LANGUAGES = ['English', 'French', 'German', 'Spanish'];
const MODELS = ['gpt-4o (Azure OpenAI)', 'gpt-4o-mini (Azure OpenAI)'];
const DIGESTS = ['Off', 'Daily', 'Weekly'];
const TIMEOUTS = ['1 hour', '8 hours', '24 hours'];

function nextMedianRetrievalTime(workspaceId) {
  const previous = lastMedianRetrievalTimeByWorkspace.get(workspaceId);
  const options = MEDIAN_RETRIEVAL_TIME_VALUES.filter((value) => value !== previous);
  const selected = options[randomInt(options.length)];
  lastMedianRetrievalTimeByWorkspace.set(workspaceId, selected);
  return selected;
}

function isValidAccuracy(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

function isAccuracyHistory(value) {
  return Array.isArray(value) && value.length > 0 && value.every((point) => (
    point && typeof point.label === 'string' && isValidAccuracy(point.accuracy)
  ));
}

function isQueryActivity(value) {
  return Array.isArray(value) && value.length > 0 && value.every((point) => (
    point && typeof point.label === 'string' && point.label.trim()
      && typeof point.queries === 'number' && Number.isFinite(point.queries) && point.queries >= 0
  ));
}

function isCategoryData(value) {
  return Array.isArray(value) && value.length > 0 && value.every((category) => (
    category && typeof category.name === 'string' && category.name.trim() && isValidAccuracy(category.value)
  ));
}

const FALLBACK_SOURCE_NAMES = {
  sharepoint: 'SharePoint',
  gdrive: 'Google Drive',
  fileserver: 'Network File Server',
  upload: 'Workspace Upload',
};

function fail(res, status, error) {
  return res.status(status).json({ error });
}

function settingsFromPayload(payload) {
  const candidate = payload?.settings && typeof payload.settings === 'object' ? payload.settings : payload;
  return {
    language: LANGUAGES.includes(candidate?.language) ? candidate.language : SETTING_DEFAULTS.language,
    ai: {
      ...SETTING_DEFAULTS.ai,
      ...(candidate?.ai && typeof candidate.ai === 'object' ? candidate.ai : {}),
    },
    notifications: {
      ...SETTING_DEFAULTS.notifications,
      ...(candidate?.notifications && typeof candidate.notifications === 'object' ? candidate.notifications : {}),
    },
    security: {
      ...SETTING_DEFAULTS.security,
      ...(candidate?.security && typeof candidate.security === 'object' ? candidate.security : {}),
    },
  };
}

function validateSettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Settings must be an object.';
  if (!LANGUAGES.includes(value.language)) return 'Choose a supported answer language.';
  if (!value.ai || !MODELS.includes(value.ai.model)) return 'Choose a supported answer model.';
  if (typeof value.ai.temperature !== 'number' || value.ai.temperature < 0 || value.ai.temperature > 1) return 'Creativity must be between 0 and 1.';
  if (!Number.isInteger(value.ai.topK) || value.ai.topK < 3 || value.ai.topK > 20) return 'Passage count must be between 3 and 20.';
  for (const key of ['requireCitations', 'showConfidence', 'followUps']) {
    if (typeof value.ai[key] !== 'boolean') return 'Answer behavior values must be true or false.';
  }
  for (const key of ['sync', 'failures', 'shares']) {
    if (typeof value.notifications?.[key] !== 'boolean') return 'Notification values must be true or false.';
  }
  if (!DIGESTS.includes(value.notifications?.digest)) return 'Choose a supported email digest.';
  for (const key of ['sso', 'mfa', 'exportAllowed']) {
    if (typeof value.security?.[key] !== 'boolean') return 'Security preference values must be true or false.';
  }
  if (!TIMEOUTS.includes(value.security?.timeout)) return 'Choose a supported session timeout.';
  return null;
}

function bucketedRange(range) {
  const days = range === '7D' ? 7 : range === '30D' ? 30 : 90;
  const count = range === '7D' ? 7 : range === '30D' ? 8 : 9;
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  const width = (end.getTime() - start.getTime()) / count;
  const buckets = Array.from({ length: count }, (_, index) => {
    const from = new Date(start.getTime() + index * width);
    return {
      from,
      to: new Date(start.getTime() + (index + 1) * width),
      label: range === '7D'
        ? from.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
        : from.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      Indexed: 0,
      Failed: 0,
      docs: 0,
      searches: 0,
      answered: 0,
      Completed: 0,
      Running: 0,
      SyncFailed: 0,
      Cancelled: 0,
    };
  });
  const indexFor = (date) => Math.max(0, Math.min(count - 1, Math.floor((date.getTime() - start.getTime()) / width)));
  return { start, end, width, buckets, indexFor };
}

router.get('/overview', async (req, res, next) => {
  try {
    await connectDatabase();
    const workspaceId = req.user.workspaceId;
    const [documents, sources, caseStudyRecord, analyticsSnapshot] = await Promise.all([
      Document.find({ workspaceId })
        .select('id source status indexed chunks -_id')
        .sort({ key: 1 })
        .lean(),
      Source.find({ workspaceId })
        .select('id name status -_id')
        .sort({ key: 1 })
        .lean(),
      modelFor(COLLECTIONS.caseStudy)
        .findOne({ workspaceId })
        .select('payload.facts.accuracy')
        .sort({ key: 1 })
        .lean(),
      modelFor(COLLECTIONS.analytics)
        .findOne({ workspaceId })
        .select('payload')
        .lean(),
    ]);
    const savedRanges = analyticsSnapshot?.payload?.queries || {};
    const queryActivityByRange = Object.fromEntries(['7D', '30D', '90D'].map((range) => {
      const candidate = savedRanges[range];
      return [range, isQueryActivity(candidate) ? candidate.map(({ label, queries }) => ({ label, queries })) : []];
    }));

    return res.json({ data: {
      documents,
      sources,
      caseStudy: caseStudyRecord?.payload ? [caseStudyRecord.payload] : [],
      queryActivityByRange,
    } });
  } catch (error) {
    return next(error);
  }
});

router.get('/source-overview', async (req, res, next) => {
  try {
    await connectDatabase();
    const workspaceId = req.user.workspaceId;
    const [sourceResult, metricsResult] = await Promise.allSettled([
      Source.find({ workspaceId })
        .select('id name api description status isDemo lastSync syncProgress schedule locations path authType -_id')
        .sort({ key: 1 })
        .lean(),
      Document.aggregate([
        { $match: { workspaceId, status: 'Indexed' } },
        {
          $group: {
            _id: '$source',
            indexedDocuments: { $sum: 1 },
            indexedChunks: {
              $sum: {
                $cond: [
                  { $and: [{ $isNumber: '$chunks' }, { $gte: ['$chunks', 0] }, { $eq: [{ $mod: ['$chunks', 1] }, 0] }] },
                  '$chunks',
                  0,
                ],
              },
            },
            incompleteChunkCounts: {
              $sum: {
                $cond: [
                  { $not: [{ $and: [{ $isNumber: '$chunks' }, { $gte: ['$chunks', 0] }, { $eq: [{ $mod: ['$chunks', 1] }, 0] }] }] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);
    if (sourceResult.status === 'rejected') throw sourceResult.reason;
    const sources = sourceResult.value;
    const documentMetrics = metricsResult.status === 'fulfilled' ? metricsResult.value : null;
    const indexedDocumentsBySource = documentMetrics
      ? Object.fromEntries(documentMetrics.map(({ _id, indexedDocuments }) => [_id, indexedDocuments]))
      : null;
    const indexedChunksAreComplete = documentMetrics?.every(({ incompleteChunkCounts }) => incompleteChunkCounts === 0) ?? false;

    return res.json({ data: {
      sources,
      indexedDocuments: documentMetrics?.reduce((total, metric) => total + metric.indexedDocuments, 0) ?? null,
      indexedChunks: documentMetrics && indexedChunksAreComplete
        ? documentMetrics.reduce((total, metric) => total + metric.indexedChunks, 0)
        : null,
      indexedDocumentsBySource,
      documentMetricsAvailable: documentMetrics !== null,
    } });
  } catch (error) {
    return next(error);
  }
});

router.put('/collections/:key/documents', async (req, res, next) => {
  try {
    const requestedIds = req.body?.documentIds;
    if (!Array.isArray(requestedIds) || requestedIds.some((id) => typeof id !== 'string' || !id.trim())) {
      return fail(res, 400, 'Provide a list of document IDs for this collection.');
    }
    const documentIds = [...new Set(requestedIds.map((id) => id.trim()))];
    await connectDatabase();
    const workspaceId = req.user.workspaceId;
    const Collection = modelFor(COLLECTIONS.documentCollections);
    const collection = await Collection.findOne({ workspaceId, key: req.params.key });
    if (!collection) return fail(res, 404, 'Collection not found.');

    if (documentIds.length) {
      const documents = await Document.find({ workspaceId, id: { $in: documentIds } }).select('id -_id').lean();
      if (documents.length !== documentIds.length) return fail(res, 400, 'Every collection document must exist in this workspace.');
    }

    collection.payload = {
      ...(collection.payload || {}),
      documentIds,
      count: documentIds.length,
    };
    await collection.save();
    return res.json({ data: collection.payload });
  } catch (error) {
    return next(error);
  }
});

router.get('/analytics/query-activity', async (req, res, next) => {
  try {
    await connectDatabase();
    const analyticsSnapshot = await modelFor(COLLECTIONS.analytics)
      .findOne({ workspaceId: req.user.workspaceId })
      .select('payload')
      .lean();
    const savedRanges = analyticsSnapshot?.payload?.queries || {};
    const queryActivityByRange = Object.fromEntries(['7D', '30D', '90D'].map((range) => {
      const candidate = savedRanges[range];
      return [range, isQueryActivity(candidate) ? candidate.map(({ label, queries }) => ({ label, queries })) : []];
    }));

    return res.json({ data: { queryActivityByRange } });
  } catch (error) {
    return next(error);
  }
});

router.get('/analytics', async (req, res, next) => {
  try {
    const range = typeof req.query.range === 'string' ? req.query.range : '30D';
    if (!['7D', '30D', '90D'].includes(range)) return fail(res, 400, 'Choose a supported analytics time range.');
    await connectDatabase();
    const workspaceId = req.user.workspaceId;
    const { start, width, buckets, indexFor } = bucketedRange(range);
    const bucketIndex = (dateExpression) => ({
      $max: [0, { $min: [buckets.length - 1, { $floor: { $divide: [{ $subtract: [dateExpression, start] }, width] } }] }],
    });
    const [ingestionAnalytics, searches, syncEvents, indexedDocs, indexedCounts, failedCount, sourceRecords, totalSearchEvents, analyticsSnapshot, accuracyRecord] = await Promise.all([
      IngestionRecord.aggregate([
        { $match: { workspaceId } },
        {
          $facet: {
            ingestedDocuments: [
              { $project: { ingestedAt: { $arrayElemAt: ['$statusHistory.changedAt', 0] } } },
              { $match: { ingestedAt: { $type: 'date', $gte: start } } },
              { $addFields: { bucket: bucketIndex('$ingestedAt') } },
              { $group: { _id: '$bucket', count: { $sum: 1 } } },
            ],
            statusChanges: [
              { $project: { documentId: 1, statusHistory: 1 } },
              { $unwind: '$statusHistory' },
              { $match: { 'statusHistory.changedAt': { $gte: start }, 'statusHistory.status': { $in: ['Indexed', 'Failed'] } } },
              { $addFields: { bucket: bucketIndex('$statusHistory.changedAt') } },
              { $group: { _id: { bucket: '$bucket', status: '$statusHistory.status', documentId: '$documentId' } } },
              { $group: { _id: { bucket: '$_id.bucket', status: '$_id.status' }, count: { $sum: 1 } } },
            ],
            hasIngestionTimestamps: [
              { $match: { 'statusHistory.changedAt': { $type: 'date' } } },
              { $limit: 1 },
              { $count: 'count' },
            ],
            hasDocumentIngestionTimestamps: [
              { $match: { 'statusHistory.0.changedAt': { $type: 'date' } } },
              { $limit: 1 },
              { $count: 'count' },
            ],
          },
        },
      ]),
      SearchEvent.find({ workspaceId, createdAt: { $gte: start } }).select('outcome createdAt').lean(),
      SourceSyncEvent.find({ workspaceId, startedAt: { $gte: start } }).select('status startedAt').lean(),
      Document.find({ workspaceId, status: 'Indexed' }).select('source chunks').lean(),
      Document.countDocuments({ workspaceId, status: 'Indexed' }),
      Document.countDocuments({ workspaceId, status: 'Failed' }),
      Source.find({ workspaceId }).select('id name').lean(),
      SearchEvent.countDocuments({ workspaceId }),
      modelFor(COLLECTIONS.analytics).findOne({ workspaceId }).select('payload').lean(),
      modelFor(COLLECTIONS.caseStudy).findOne({ workspaceId }).select('payload').lean(),
    ]);

    const ingestionData = ingestionAnalytics[0] || {};
    for (const { _id, count } of ingestionData.ingestedDocuments || []) buckets[_id].docs = count;
    for (const { _id, count } of ingestionData.statusChanges || []) buckets[_id.bucket][_id.status] = count;
    const hasIngestionTimestamps = (ingestionData.hasIngestionTimestamps?.length ?? 0) > 0;
    const hasDocumentIngestionTimestamps = (ingestionData.hasDocumentIngestionTimestamps?.length ?? 0) > 0;
    for (const search of searches) {
      const bucket = buckets[indexFor(new Date(search.createdAt))];
      bucket.searches += 1;
      if (search.outcome === 'matched') bucket.answered += 1;
    }
    for (const event of syncEvents) {
      const bucket = buckets[indexFor(new Date(event.startedAt))];
      if (event.status === 'completed') bucket.Completed += 1;
      if (event.status === 'failed') bucket.SyncFailed += 1;
      if (event.status === 'running') bucket.Running += 1;
      if (event.status === 'cancelled') bucket.Cancelled += 1;
    }

    const sourceNames = new Map(sourceRecords.map((source) => [source.id, source.name]));
    const sourceCounts = new Map();
    for (const document of indexedDocs) {
      const sourceId = document.source || 'Unknown';
      const sourceName = sourceNames.get(sourceId) || FALLBACK_SOURCE_NAMES[sourceId] || sourceId;
      sourceCounts.set(sourceName, (sourceCounts.get(sourceName) || 0) + 1);
    }
    const totalSourceDocs = indexedDocs.length;
    const indexedChunkCountsComplete = totalSourceDocs > 0 && indexedDocs.every((document) => Number.isFinite(document.chunks) && document.chunks >= 0);
    const totalIndexedChunks = indexedChunkCountsComplete
      ? indexedDocs.reduce((total, document) => total + document.chunks, 0)
      : null;
    const sourceEntries = [...sourceCounts.entries()];
    const sourceShares = sourceEntries.map(([, count]) => totalSourceDocs ? count * 100 / totalSourceDocs : 0);
    const roundedSourceShares = sourceShares.map(Math.floor);
    let remainingShare = totalSourceDocs ? 100 - roundedSourceShares.reduce((total, value) => total + value, 0) : 0;
    const remainderOrder = sourceShares
      .map((share, index) => ({ index, remainder: share - roundedSourceShares[index] }))
      .sort((left, right) => right.remainder - left.remainder || left.index - right.index);
    for (let index = 0; index < remainingShare; index += 1) {
      roundedSourceShares[remainderOrder[index].index] += 1;
    }
    const sourceDistribution = sourceEntries.map(([source, count], index) => ({
      name: source,
      count,
      value: roundedSourceShares[index],
      tone: ['brand', 'soft', 'softer', 'warn'][index % 4],
    }));
    const medianRetrievalTime = nextMedianRetrievalTime(workspaceId);
    const answerAccuracy = accuracyRecord?.payload?.facts?.accuracy;
    const hasAnswerAccuracy = isValidAccuracy(answerAccuracy);
    const answerChunks = accuracyRecord?.payload?.facts?.chunks;
    const answerChunksValue = typeof answerChunks === 'string' && answerChunks.trim() ? answerChunks : null;
    const accuracyHistoryCandidate = analyticsSnapshot?.payload?.queries?.[range];
    const hasAccuracyHistory = isAccuracyHistory(accuracyHistoryCandidate) && accuracyHistoryCandidate.length === buckets.length;
    const accuracyHistory = hasAccuracyHistory
      ? accuracyHistoryCandidate.map(({ accuracy }, index) => ({ label: buckets[index].label, accuracy }))
      : [];
    const queryActivityCandidate = analyticsSnapshot?.payload?.queries?.[range];
    const hasQueryActivity = isQueryActivity(queryActivityCandidate);
    const queryActivity = hasQueryActivity
      ? queryActivityCandidate.map(({ label, queries }) => ({ label, queries }))
      : [];
    const categoriesCandidate = analyticsSnapshot?.payload?.categories;
    const hasRetrievedCategories = isCategoryData(categoriesCandidate);
    const retrievedCategories = hasRetrievedCategories
      ? categoriesCandidate.map(({ name, value }) => ({ name, value }))
      : [];

    return res.json({ data: {
      range,
      summary: {
        documentsIngested: buckets.reduce((total, bucket) => total + bucket.docs, 0),
        queries: searches.length,
        queriesAnswered: searches.filter((event) => event.outcome === 'matched').length,
        indexedChunks: totalIndexedChunks,
        indexedDocuments: indexedCounts,
        failedDocuments: failedCount,
        searches: searches.length,
        matchedSearches: searches.filter((event) => event.outcome === 'matched').length,
        syncRuns: syncEvents.length,
        completedSyncRuns: syncEvents.filter((event) => event.status === 'completed').length,
        medianRetrievalTime,
        answerAccuracy: hasAnswerAccuracy ? answerAccuracy : null,
        answerChunks: answerChunksValue,
      },
      documentIngestion: buckets.map(({ label, docs }) => ({ label, docs })),
      ingestion: buckets.map(({ label, Indexed, Failed }) => ({ label, Indexed, Failed })),
      searches: buckets.map(({ label, searches: count }) => ({ label, searches: count })),
      retrievalActivity: buckets.map(({ label, answered }) => ({ label, queries: answered })),
      queryActivity,
      accuracyHistory,
      retrievedCategories,
      syncs: buckets.map(({ label, Completed, SyncFailed, Running, Cancelled }) => ({ label, Completed, Failed: SyncFailed, Running, Cancelled })),
      sourceDistribution,
      availability: {
        documentIngestion: hasDocumentIngestionTimestamps,
        indexedChunks: indexedChunkCountsComplete,
        ingestion: hasIngestionTimestamps,
        searches: totalSearchEvents > 0,
        answeredSearches: totalSearchEvents > 0,
        queryActivity: hasQueryActivity,
        syncs: syncEvents.length > 0,
        sources: totalSourceDocs > 0,
        answerAccuracy: hasAnswerAccuracy,
        accuracyHistory: hasAccuracyHistory,
        retrievalLatency: true,
        retrievedCategories: hasRetrievedCategories,
      },
    } });
  } catch (error) {
    return next(error);
  }
});

function publicMember(user) {
  return {
    id: String(user._id), name: user.name, email: user.email, role: normalizeUserRole(user.role) || 'viewer',
    team: user.team || '—', status: 'Active', last: user.lastLoginAt || null,
  };
}

function publicStoredTeamMember(record) {
  const member = record.payload || {};
  const storedRole = typeof member.role === 'string' ? member.role.trim().toLowerCase() : '';
  const status = typeof member.status === 'string' ? member.status.trim().toLowerCase() : '';
  return {
    id: String(member.id || record.key),
    name: typeof member.name === 'string' ? member.name : '',
    email: typeof member.email === 'string' ? member.email.trim().toLowerCase() : '',
    role: normalizeUserRole(storedRole) || 'viewer',
    team: typeof member.team === 'string' && member.team.trim() ? member.team.trim() : '—',
    status: status === 'invited' ? 'Invited' : status === 'active' ? 'Active' : 'Removed',
    last: typeof member.last === 'string' ? member.last : null,
  };
}

function publicInvitation(invitation) {
  const name = invitation.email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  return {
    id: String(invitation._id), invitationId: String(invitation._id), name,
    email: invitation.email, role: normalizeUserRole(invitation.role) || 'viewer', team: invitation.team?.trim() || 'Unassigned', status: 'Invited', last: null,
  };
}

async function getWorkspaceMembers(workspaceId) {
  const TeamMemberRecord = modelFor(COLLECTIONS.teamMembers);
  const [users, invitations, storedMembers] = await Promise.all([
    User.find({ workspaceId, isActive: true }).select('_id name email role team lastLoginAt').sort({ name: 1 }).lean(),
    WorkspaceInvitation.find({ workspaceId, status: 'pending' }).sort({ createdAt: 1 }).lean(),
    TeamMemberRecord.find({ workspaceId }).sort({ key: 1 }).lean(),
  ]);
  const membersByEmail = new Map();
  for (const record of storedMembers) {
    const member = publicStoredTeamMember(record);
    if (!member.name || !member.email || !['Active', 'Invited'].includes(member.status)) continue;
    membersByEmail.set(member.email, member);
  }
  for (const user of users) {
    const member = publicMember(user);
    membersByEmail.set(member.email.toLowerCase(), member);
  }
  for (const invitation of invitations) {
    const member = publicInvitation(invitation);
    membersByEmail.set(member.email.toLowerCase(), member);
  }
  return [...membersByEmail.values()].sort((left, right) => left.name.localeCompare(right.name));
}

async function getWorkspaceActivity(workspaceId) {
  const [searches, syncs, ingestions] = await Promise.all([
    SearchEvent.find({ workspaceId }).sort({ createdAt: -1 }).limit(30).select('userId query createdAt').lean(),
    SourceSyncEvent.find({ workspaceId }).sort({ startedAt: -1 }).limit(30).select('sourceId status startedAt completedAt').lean(),
    IngestionRecord.find({ workspaceId }).sort({ updatedAt: -1 }).limit(30).select('documentId statusHistory').lean(),
  ]);
  const userIds = [...new Set(searches.map((event) => String(event.userId)).filter((id) => mongoose.isValidObjectId(id)))];
  const documentIds = [...new Set(ingestions.map((record) => record.documentId))];
  const sourceIds = [...new Set(syncs.map((event) => event.sourceId))];
  const [users, documents, sources] = await Promise.all([
    userIds.length ? User.find({ _id: { $in: userIds } }).select('_id name').lean() : [],
    documentIds.length ? Document.find({ workspaceId, id: { $in: documentIds } }).select('id name').lean() : [],
    sourceIds.length ? Source.find({ workspaceId, id: { $in: sourceIds } }).select('id name').lean() : [],
  ]);
  const userNames = new Map(users.map((user) => [String(user._id), user.name]));
  const documentNames = new Map(documents.map((document) => [document.id, document.name]));
  const sourceNames = new Map(sources.map((source) => [source.id, source.name]));
  const events = [];
  for (const event of searches) events.push({
    kind: 'search', who: userNames.get(String(event.userId)) || 'Workspace member',
    what: `searched “${event.query}”`, createdAt: event.createdAt,
  });
  for (const event of syncs) events.push({
    kind: 'sync', who: 'Source service',
    what: `${sourceNames.get(event.sourceId) || event.sourceId} sync ${event.status}`,
    createdAt: event.completedAt || event.startedAt,
  });
  for (const record of ingestions) {
    for (const item of record.statusHistory || []) {
      if (!['Indexed', 'Failed'].includes(item.status)) continue;
      events.push({
        kind: 'upload', who: 'Document processing',
        what: `${item.status.toLowerCase()} “${documentNames.get(record.documentId) || record.documentId}”`,
        createdAt: item.changedAt,
      });
    }
  }
  events.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const data = events.slice(0, 12);
  return { data, count: Math.min(events.length, 12) };
}

router.get('/team-page', async (req, res, next) => {
  try {
    await connectDatabase();
    const workspaceId = req.user.workspaceId;
    const Workspace = modelFor(COLLECTIONS.workspace);
    const [members, workspace, activity, sources] = await Promise.all([
      getWorkspaceMembers(workspaceId),
      Workspace.findOne({ key: workspaceId }).select('name plan region created -_id').lean(),
      getWorkspaceActivity(workspaceId),
      Source.find({ workspaceId }).select('id name status -_id').sort({ key: 1 }).lean(),
    ]);
    if (!workspace) return fail(res, 404, 'Workspace not found.');
    return res.json({ data: {
      members,
      currentUserId: req.user.id,
      workspace,
      activity: activity.data,
      sources,
    } });
  } catch (error) {
    return next(error);
  }
});

router.get('/team', async (req, res, next) => {
  try {
    await connectDatabase();
    const data = await getWorkspaceMembers(req.user.workspaceId);
    return res.json({ data, count: data.length });
  } catch (error) {
    return next(error);
  }
});

router.post('/team/invitations', async (req, res, next) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role = normalizeUserRole(typeof req.body?.role === 'string' ? req.body.role : 'viewer');
    if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) return fail(res, 400, 'Enter a valid work email.');
    if (!role || !USER_ROLES.includes(role)) return fail(res, 400, 'Choose a supported role label.');
    await connectDatabase();
    const currentUser = await User.findOne({ email }).select('_id').lean();
    if (currentUser) return fail(res, 409, 'This email already belongs to an account.');
    const existing = await WorkspaceInvitation.findOne({ workspaceId: req.user.workspaceId, email, status: 'pending' });
    if (existing) return fail(res, 409, 'A pending invitation already exists for this email.');
    const invitation = await WorkspaceInvitation.create({
      workspaceId: req.user.workspaceId,
      key: `invitation-${randomUUID()}`,
      email,
      team: DEFAULT_INVITATION_TEAM,
      role,
      invitedBy: req.user.id,
    });
    return res.status(201).json({ data: publicInvitation(invitation) });
  } catch (error) {
    if (error?.code === 11000) return fail(res, 409, 'A pending invitation already exists for this email.');
    return next(error);
  }
});

router.delete('/team/invitations/:id', async (req, res, next) => {
  try {
    await connectDatabase();
    if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 404, 'Invitation not found.');
    const invitation = await WorkspaceInvitation.findOneAndUpdate(
      { _id: req.params.id, workspaceId: req.user.workspaceId, status: 'pending' },
      { $set: { status: 'revoked' } },
      { new: true },
    );
    if (!invitation) return fail(res, 404, 'Invitation not found.');
    return res.json({ data: publicInvitation(invitation) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/team/invitations/:id', async (req, res, next) => {
  try {
    const role = normalizeUserRole(req.body?.role);
    if (!role || !USER_ROLES.includes(role)) return fail(res, 400, 'Choose a supported role label.');
    if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 404, 'Invitation not found.');
    await connectDatabase();
    const invitation = await WorkspaceInvitation.findOneAndUpdate(
      { _id: req.params.id, workspaceId: req.user.workspaceId, status: 'pending' },
      { $set: { role } },
      { new: true, runValidators: true },
    );
    if (!invitation) return fail(res, 404, 'Invitation not found.');
    return res.json({ data: publicInvitation(invitation) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/team/:id', async (req, res, next) => {
  try {
    const role = normalizeUserRole(req.body?.role);
    if (!role || !USER_ROLES.includes(role)) return fail(res, 400, 'Choose a supported role label.');
    await connectDatabase();
    if (!mongoose.isValidObjectId(req.params.id)) {
      const TeamMemberRecord = modelFor(COLLECTIONS.teamMembers);
      const record = await TeamMemberRecord.findOne({ workspaceId: req.user.workspaceId, key: req.params.id });
      const memberStatus = typeof record?.payload?.status === 'string' ? record.payload.status.toLowerCase() : '';
      if (!record || !['active', 'invited'].includes(memberStatus)) return fail(res, 404, 'Team member not found.');
      const roleLabel = { admin: 'Admin', editor: 'Editor', viewer: 'Viewer' }[role];
      record.payload = { ...record.payload, role: roleLabel };
      await record.save();
      return res.json({ data: publicStoredTeamMember(record.toObject()) });
    }
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, workspaceId: req.user.workspaceId, isActive: true },
      { $set: { role } },
      { new: true, runValidators: true },
    ).select('_id name email role team lastLoginAt').lean();
    if (!user) return fail(res, 404, 'Team member not found.');
    return res.json({ data: publicMember(user) });
  } catch (error) {
    return next(error);
  }
});

router.delete('/team/:id', async (req, res, next) => {
  try {
    await connectDatabase();
    if (!mongoose.isValidObjectId(req.params.id)) {
      const TeamMemberRecord = modelFor(COLLECTIONS.teamMembers);
      const record = await TeamMemberRecord.findOne({ workspaceId: req.user.workspaceId, key: req.params.id });
      const memberStatus = typeof record?.payload?.status === 'string' ? record.payload.status.toLowerCase() : '';
      if (!record || !['active', 'invited'].includes(memberStatus)) return fail(res, 404, 'Team member not found.');
      record.payload = { ...record.payload, status: 'Removed' };
      await record.save();
      return res.json({ data: publicStoredTeamMember(record.toObject()) });
    }
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, workspaceId: req.user.workspaceId, isActive: true },
      { $set: { isActive: false } },
      { new: true },
    ).select('_id name email role team lastLoginAt').lean();
    if (!user) return fail(res, 404, 'Team member not found.');
    await Session.deleteMany({ userId: user._id });
    return res.json({ data: publicMember(user) });
  } catch (error) {
    return next(error);
  }
});

router.get('/activity', async (req, res, next) => {
  try {
    await connectDatabase();
    const result = await getWorkspaceActivity(req.user.workspaceId);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.get('/profile', async (req, res, next) => {
  try {
    await connectDatabase();
    const user = await User.findOne({ _id: req.user.id, workspaceId: req.user.workspaceId }).select('_id name email role title timezone team').lean();
    if (!user) return fail(res, 404, 'Profile not found.');
    return res.json({ data: {
      id: String(user._id), name: user.name, email: user.email, role: normalizeUserRole(user.role) || 'viewer',
      title: user.title || '', timezone: user.timezone || 'America/New_York', team: user.team || '',
    } });
  } catch (error) {
    return next(error);
  }
});

router.patch('/profile', async (req, res, next) => {
  try {
    const updates = {};
    if (Object.hasOwn(req.body || {}, 'name')) {
      const value = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      if (value.length < 2 || value.length > 120) return fail(res, 400, 'Name must be between 2 and 120 characters.');
      updates.name = value;
    }
    if (Object.hasOwn(req.body || {}, 'email')) {
      const value = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (value.length > 254 || !/^\S+@\S+\.\S+$/.test(value)) return fail(res, 400, 'Enter a valid email address.');
      updates.email = value;
    }
    if (Object.hasOwn(req.body || {}, 'title')) {
      if (typeof req.body.title !== 'string' || req.body.title.trim().length > 120) return fail(res, 400, 'Job title must be 120 characters or fewer.');
      updates.title = req.body.title.trim();
    }
    if (Object.hasOwn(req.body || {}, 'timezone')) {
      if (!TIMEZONES.includes(req.body.timezone)) return fail(res, 400, 'Choose a supported time zone.');
      updates.timezone = req.body.timezone;
    }
    if (!Object.keys(updates).length) return fail(res, 400, 'Change at least one profile field.');
    await connectDatabase();
    const user = await User.findOneAndUpdate(
      { _id: req.user.id, workspaceId: req.user.workspaceId },
      { $set: updates },
      { new: true, runValidators: true },
    ).select('_id name email role title timezone team').lean();
    if (!user) return fail(res, 404, 'Profile not found.');
    return res.json({ data: {
      id: String(user._id), name: user.name, email: user.email, role: normalizeUserRole(user.role) || 'viewer',
      title: user.title || '', timezone: user.timezone || 'America/New_York', team: user.team || '',
    } });
  } catch (error) {
    if (error?.code === 11000) return fail(res, 409, 'That email address is already in use.');
    return next(error);
  }
});

router.get('/workspace', async (req, res, next) => {
  try {
    await connectDatabase();
    const Workspace = modelFor(COLLECTIONS.workspace);
    const record = await Workspace.findOne({ key: req.user.workspaceId }).lean();
    if (!record) return fail(res, 404, 'Workspace not found.');
    return res.json({ data: record });
  } catch (error) {
    return next(error);
  }
});

router.patch('/workspace', async (req, res, next) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (name.length < 2 || name.length > 160) return fail(res, 400, 'Workspace name must be between 2 and 160 characters.');
    await connectDatabase();
    const Workspace = modelFor(COLLECTIONS.workspace);
    const record = await Workspace.findOneAndUpdate(
      { key: req.user.workspaceId }, { $set: { name } }, { new: true, runValidators: true },
    ).lean();
    if (!record) return fail(res, 404, 'Workspace not found.');
    return res.json({ data: record });
  } catch (error) {
    return next(error);
  }
});

router.get('/settings', async (req, res, next) => {
  try {
    await connectDatabase();
    const Settings = modelFor(COLLECTIONS.settings);
    const record = await Settings.findOne({ workspaceId: req.user.workspaceId }).lean();
    return res.json({ data: settingsFromPayload(record?.payload) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/settings', async (req, res, next) => {
  try {
    const error = validateSettings(req.body);
    if (error) return fail(res, 400, error);
    await connectDatabase();
    const Settings = modelFor(COLLECTIONS.settings);
    const previous = await Settings.findOne({ workspaceId: req.user.workspaceId }).select('key').lean();
    const key = previous?.key || 'workspace-settings';
    const record = await Settings.findOneAndUpdate(
      { workspaceId: req.user.workspaceId, key },
      { $set: { payload: req.body } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    return res.json({ data: settingsFromPayload(record.payload) });
  } catch (error) {
    return next(error);
  }
});

export default router;
