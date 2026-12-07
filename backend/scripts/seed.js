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
  let total = 0;

  for (const fileName of files) {
    const key = fileName.slice(0, -5);
    const collection = collectionForFile.get(key);
    if (!collection) throw new Error(`No Mongo collection is configured for seed file ${fileName}`);
    const values = JSON.parse(await readFile(path.join(directory, fileName), 'utf8'));
    if (!Array.isArray(values)) throw new Error(`${fileName} must contain a JSON array`);
    const Model = modelFor(collection);
    if (values.length) {
      const structured = isStructuredCollection(collection);
      const operations = values.map((record, index) => {
        const stableKey = recordKey(record, index, key);
        return {
          updateOne: {
            filter: { key: stableKey },
            update: structured
              ? { $set: { ...record, key: stableKey }, $unset: { payload: '' } }
              : { $set: { payload: record } },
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
