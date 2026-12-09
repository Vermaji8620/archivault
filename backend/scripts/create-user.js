import '../src/config/env.js';
import { connectDatabase, closeDatabase } from '../src/config/database.js';
import { hashPassword } from '../src/auth/password.js';
import { Session } from '../src/models/Session.js';
import { User, USER_ROLES, normalizeUserRole } from '../src/models/User.js';
import { Workspace } from '../src/models/Workspace.js';

const email = process.env.BOOTSTRAP_USER_EMAIL?.trim().toLowerCase();
const name = process.env.BOOTSTRAP_USER_NAME?.trim();
const password = process.env.BOOTSTRAP_USER_PASSWORD;
const requestedRole = process.env.BOOTSTRAP_USER_ROLE?.trim() || 'editor';
const role = normalizeUserRole(requestedRole);
const workspaceId = process.env.BOOTSTRAP_WORKSPACE_ID?.trim() || 'Hale & Partners';
const workspaceName = process.env.BOOTSTRAP_WORKSPACE_NAME?.trim() || workspaceId;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function createUser() {
  if (!email || !EMAIL_RE.test(email) || email.length > 254) {
    throw new Error('Set a valid BOOTSTRAP_USER_EMAIL in backend/.env.local.');
  }
  if (!name || name.length < 2 || name.length > 120) {
    throw new Error('Set BOOTSTRAP_USER_NAME (2 to 120 characters) in backend/.env.local.');
  }
  if (!password || password.length < 12 || Buffer.byteLength(password, 'utf8') > 1024) {
    throw new Error('Set BOOTSTRAP_USER_PASSWORD to a password at least 12 characters long.');
  }
  if (!role || !USER_ROLES.includes(role)) {
    throw new Error(`BOOTSTRAP_USER_ROLE must be one of: ${USER_ROLES.join(', ')}.`);
  }

  await connectDatabase();
  await Workspace.updateOne(
    { key: workspaceId },
    { $setOnInsert: { key: workspaceId, id: workspaceId, name: workspaceName } },
    { upsert: true, runValidators: true },
  );
  await User.init();
  await Session.init();
  if (await User.exists({ email })) throw new Error(`An account already exists for ${email}.`);

  const passwordHash = await hashPassword(password);
  await User.create({ name, email, passwordHash, role, workspaceId });
  console.log(`Created ${role} account for ${email}.`);
}

try {
  await createUser();
} catch (error) {
  console.error(`User creation failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
