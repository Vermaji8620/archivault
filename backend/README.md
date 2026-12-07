# ArchiVault backend

Node.js + Express API with MongoDB persistence through Mongoose. The API and seed command share a cached connection helper. Authentication is intentionally not included in this setup phase.

## Local setup

1. Install Node.js 20 or newer.
2. Open a terminal in `backend` and run `npm install`.
3. Edit `.env.local` and set `MONGODB_URI` to your MongoDB connection string. Keep credentials in this ignored file or your deployment environment.
4. Start the API with `npm run dev`.
5. Once you are ready to write the sample records to the database, run `npm run seed`. This upserts the reference records by stable key and does not clear collections.

The API listens on `http://localhost:4000` by default. `GET /api/health/live` checks process liveness without touching MongoDB. `GET /api/health` checks the database connection. Seed-backed GET endpoints include documents, ingestion, sources, source labels, folders, collections, answers, recent searches, dashboard summary, team, permissions, activity, notifications, workspace, profile, case study, settings, reference config, and analytics under `/api/`.

Documents, sources, and ingestion records now have dedicated Mongoose schemas with validation and query indexes. Their list routes accept status filters, and each has a detail route (`/api/documents/:id`, `/api/sources/:id`, `/api/ingestion/:key`). The other reference datasets continue to use the generic seed-record model. Re-run `npm run seed` after this update to upsert those three datasets into their structured record shape; it is still an upsert and does not clear collections. Authentication, user accounts, file upload, and a live indexing worker remain future work.

## Seed snapshots

`seed-data/` contains separate JSON snapshots for all sample data read from the supplied data module and page-level examples: documents, ingestion state, sources and labels, folders, collections, search answers/citations/history, analytics and dashboard figures, team members and permissions, activity, notifications, workspace/profile/settings, case-study facts, and reference UI options. All records are illustrative sample/reference data, not imported customer documents. The sample profile contains no credentials, and no authentication or access-control implementation is included yet.

The `npm run seed` command writes to MongoDB. It has been added for you to run when you are ready; it is not run automatically by `npm install`, the API startup, or Vercel deployment.

## Vercel deployment

Create a separate Vercel project with **Root Directory** set to `backend`. Set `MONGODB_URI`, `CLIENT_ORIGIN`, and `NODE_ENV=production` in the Vercel project environment. Vercel detects the Express app exported from `src/app.js` and deploys it as a Node.js function. Do not put Mongo credentials in frontend variables or commit environment files.

