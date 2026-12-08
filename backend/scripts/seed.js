import '../src/config/env.js';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDatabase, closeDatabase } from '../src/config/database.js';
import { isStructuredCollection, modelFor } from '../src/models/SeedRecord.js';
import { COLLECTIONS } from '../src/models/collections.js';

const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../seed-data');
const collectionForFile = new Map(Object.entries(COLLECTIONS).map(([key, value]) => [key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), value]));

function recordKey(record, index, fileName) {
  return String(record.key ?? record.id ?? record.name ?? record.q ?? `${fileName}-${index + 1}`);
}

async function seed() {
  await connectDatabase();
  const files = (await readdir(directory)).filter((name) => name.endsWith('.json')).sort();
  const valuesByFile = new Map();
  for (const fileName of files) {
    const values = JSON.parse(await readFile(path.join(directory, fileName), 'utf8'));
    if (!Array.isArray(values)) throw new Error(`${fileName} must contain a JSON array`);
    valuesByFile.set(fileName, values);
  }
  const workspaceSeed = valuesByFile.get('workspace.json')?.[0];
  if (!workspaceSeed) throw new Error('workspace.json must define at least one workspace');
  const workspaceId = String(workspaceSeed.id ?? workspaceSeed.key ?? '').trim();
  if (!workspaceId) throw new Error('The workspace seed needs a stable id or key');
  const orderedFiles = [...files].sort((left, right) => Number(right === 'workspace.json') - Number(left === 'workspace.json'));
  const documents = valuesByFile.get('documents.json') ?? [];
  const sources = valuesByFile.get('sources.json') ?? [];
  const documentIds = new Set(documents.map((record) => String(record.id ?? '')));
  const sourceIds = new Set(sources.map((record) => String(record.id ?? '')));
  for (const document of documents) {
    if (!sourceIds.has(String(document.source)) && document.source !== 'upload') {
      throw new Error(`Document ${document.id ?? document.name} refers to an unknown source`);
    }
  }
  for (const ingestion of valuesByFile.get('ingestion-records.json') ?? []) {
    if (!documentIds.has(String(ingestion.documentId))) {
      throw new Error(`Ingestion record ${ingestion.key ?? ingestion.documentId} refers to an unknown document`);
    }
    if (!sourceIds.has(String(ingestion.sourceId)) && ingestion.sourceId !== 'upload') {
      throw new Error(`Ingestion record ${ingestion.key ?? ingestion.documentId} refers to an unknown source`);
    }
  }
  let total = 0;

  for (const fileName of orderedFiles) {
    const key = fileName.slice(0, -5);
    const collection = collectionForFile.get(key);
    if (!collection) throw new Error(`No Mongo collection is configured for seed file ${fileName}`);
    const values = valuesByFile.get(fileName);
    const Model = modelFor(collection);
    if (values.length) {
      const structured = isStructuredCollection(collection);
      const operations = values.map((record, index) => {
        const stableKey = recordKey(record, index, key);
        const seededRecord = collection === COLLECTIONS.workspace
          ? { ...record, id: String(record.id ?? stableKey), key: stableKey }
          : { ...record, workspaceId };
        return {
          updateOne: {
            filter: collection === COLLECTIONS.workspace ? { key: stableKey } : { workspaceId, key: stableKey },
            update: structured
              ? { $set: { ...seededRecord, key: stableKey }, $unset: { payload: '' } }
              : { $set: { workspaceId, payload: record } },
            upsert: true,
          },
        };
      });
      await Model.bulkWrite(operations, { ordered: true });
    }
    console.log(`${fileName}: ${values.length} records -> ${collection}`);
    total += values.length;
  }
  console.log(`Seed complete: ${total} records across ${files.length} collections.`);
}

try {
  await seed();
} catch (error) {
  console.error(`Seed failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
