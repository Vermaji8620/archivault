# ArchiVault backend

Node.js + Express API with MongoDB persistence through Mongoose. User accounts and signed sessions are stored and validated by the backend; public registration is disabled.

## Local setup

1. Install Node.js 20 or newer.
2. Open a terminal in `backend` and run `npm install`.
3. Edit `.env.local` and set `MONGODB_URI`. Keep the database credentials in this ignored file or your deployment environment.
4. Start the API with `npm run dev`.
5. The sample records have already been seeded. To repeat or update them, run `npm run seed`; this upserts by stable key and does not clear collections.
6. To provision a sign-in account, temporarily set `BOOTSTRAP_USER_EMAIL`, `BOOTSTRAP_USER_NAME`, `BOOTSTRAP_USER_PASSWORD`, and optionally `BOOTSTRAP_USER_ROLE` in `.env.local`, then run `npm run create-user`. The password must be at least 12 characters. Remove the temporary bootstrap variables after account creation. Public self-registration is disabled.

The API listens on `http://localhost:4000` by default. `GET /api/health/live` checks process liveness without touching MongoDB. `GET /api/health` checks the database connection. `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/me` manage sessions. All data endpoints require an active session; unsafe API methods also require a trusted request origin.

Documents, sources, ingestion records, users, and sessions have dedicated Mongoose schemas. Document, source, and ingestion list routes accept filters, and each has a detail route (`/api/documents/:id`, `/api/sources/:id`, `/api/ingestion/:key`). The other reference datasets continue to use the generic seed-record model. Authentication uses scrypt password hashes and random HTTP-only session cookies whose SHA-256 hashes are stored in MongoDB, allowing logout to revoke a session immediately. Password reset email and Google/Microsoft OAuth are not configured. File upload and a live indexing worker remain future work.

## Seed snapshots

`seed-data/` contains separate JSON snapshots for all sample data read from the supplied data module and page-level examples: documents, ingestion state, sources and labels, folders, collections, search answers/citations/history, analytics and dashboard figures, team members and permissions, activity, notifications, workspace/profile/settings, case-study facts, and reference UI options. All records are illustrative sample/reference data, not imported customer documents. User accounts are provisioned separately and are never stored in the reference seed files.

The `npm run seed` command writes to MongoDB. It is not run automatically by `npm install`, API startup, or Vercel deployment.

## Vercel deployment

Create a separate Vercel project with **Root Directory** set to `backend`. Set `MONGODB_URI`, `CLIENT_ORIGIN`, and `NODE_ENV=production` in the Vercel project environment. Vercel detects the Express app exported from `src/app.js` and deploys it as a Node.js function. Do not put Mongo credentials in frontend variables or commit environment files.

