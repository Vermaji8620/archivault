import '../src/config/env.js';
import mongoose from 'mongoose';
import { connectDatabase, closeDatabase } from '../src/config/database.js';
import { COLLECTIONS } from '../src/models/collections.js';
import { User } from '../src/models/User.js';
import { Workspace } from '../src/models/Workspace.js';
import { Document } from '../src/models/Document.js';
import { Source } from '../src/models/Source.js';
import { IngestionRecord } from '../src/models/IngestionRecord.js';
import { modelFor } from '../src/models/SeedRecord.js';

const workspaceId = process.env.BOOTSTRAP_WORKSPACE_ID?.trim() || 'Hale & Partners';
const workspaceName = process.env.BOOTSTRAP_WORKSPACE_NAME?.trim() || workspaceId;

async function migrate() {
  if (process.env.CONFIRM_SINGLE_WORKSPACE_MIGRATION !== 'true') {
    throw new Error('Set CONFIRM_SINGLE_WORKSPACE_MIGRATION=true after confirming this database belongs to one workspace.');
  }

  await connectDatabase();
  const rawWorkspaces = mongoose.connection.db.collection(COLLECTIONS.workspace);
  const workspaceRecords = await rawWorkspaces.find({}).toArray();
  if (workspaceRecords.length > 1) {
    throw new Error('Multiple workspaces were found. Assign each existing user and record to its workspace before migrating ownership.');
  }
  const legacyWorkspace = workspaceRecords.find((record) => record.payload) ?? null;
  const existingWorkspaceId = String(workspaceRecords[0]?.key ?? '').trim();
  if (existingWorkspaceId && existingWorkspaceId !== workspaceId) {
    throw new Error(`The existing workspace id is ${existingWorkspaceId}. Set BOOTSTRAP_WORKSPACE_ID to that value before migrating.`);
  }
  const workspacePayload = legacyWorkspace?.payload ?? {};
  const workspaceData = {
    key: workspaceId,
    id: workspaceId,
    name: workspacePayload.name || workspaceName,
    plan: workspacePayload.plan ?? null,
    region: workspacePayload.region ?? null,
    created: workspacePayload.created ?? null,
  };
  if (legacyWorkspace) {
    const workspaceConflict = await rawWorkspaces.findOne({ key: workspaceId, _id: { $ne: legacyWorkspace._id } });
    if (workspaceConflict) throw new Error(`A different record already uses workspace id ${workspaceId}.`);
    await rawWorkspaces.updateOne(
      { _id: legacyWorkspace._id },
      { $set: workspaceData, $unset: { payload: '' } },
    );
  } else {
    await Workspace.updateOne({ key: workspaceId }, { $set: workspaceData }, { upsert: true, runValidators: true });
  }

  const users = await User.updateMany({ workspaceId: { $exists: false } }, { $set: { workspaceId } });
  const collections = [
    COLLECTIONS.documents,
    COLLECTIONS.sources,
    COLLECTIONS.ingestionRecords,
    ...Object.values(COLLECTIONS).filter((collection) => ![
      COLLECTIONS.workspace,
      COLLECTIONS.documents,
      COLLECTIONS.sources,
      COLLECTIONS.ingestionRecords,
    ].includes(collection)),
  ];
  let migratedRecords = 0;
  for (const collection of collections) {
    const Model = modelFor(collection);
    const result = await Model.updateMany(
      { workspaceId: { $exists: false } },
      { $set: { workspaceId } },
    );
    migratedRecords += result.modifiedCount;
  }

  // Remove pre-ownership global key indexes after records are assigned, then
  // create the new workspace-scoped indexes. This is intentionally explicit.
  for (const collection of collections) {
    const raw = mongoose.connection.db.collection(collection);
    const indexes = await raw.indexes();
    const oldKeyIndex = indexes.find((index) => index.name === 'key_1' && index.unique);
    if (oldKeyIndex) await raw.dropIndex(oldKeyIndex.name);
  }
  await Promise.all([
    Workspace.createIndexes(),
    User.createIndexes(),
    Document.createIndexes(),
    Source.createIndexes(),
    IngestionRecord.createIndexes(),
    ...collections.filter((collection) => ![
      COLLECTIONS.workspace,
      COLLECTIONS.documents,
      COLLECTIONS.sources,
      COLLECTIONS.ingestionRecords,
    ].includes(collection)).map((collection) => modelFor(collection).createIndexes()),
  ]);
  console.log(`Workspace ownership assigned to ${users.modifiedCount} users and ${migratedRecords} records.`);
}

try {
  await migrate();
} catch (error) {
  console.error(`Workspace ownership migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
