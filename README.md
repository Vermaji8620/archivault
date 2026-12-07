# ArchiVault

ArchiVault is organized as two separate deployable projects: a Node.js/MongoDB backend and a Next.js client. The supplied demo and case study are kept under `demo/` as local reference material and are excluded from Git commits.

## Prerequisites

- Node.js 20.9 or newer and npm.
- A MongoDB connection string for the database you want to use.

## Initial setup

### 1. Backend

```powershell
cd backend
npm install
```

Set `MONGODB_URI` in `backend/.env.local` (or copy `.env.example` to `.env.local`). Keep database credentials server-side. Start the API with:

```powershell
npm run dev
```

The API runs at `http://localhost:4000`. Check process liveness at `/api/health/live` and Mongo connectivity at `/api/health`. Data routes require a provisioned user session; see `backend/README.md` to create the initial account.

### 2. Seed data (completed)

The data snapshots are in `backend/seed-data/`, split by type. The seed command has been run successfully: 74 records across 19 collections. To update them after changing the snapshots, run this from `backend`:

```powershell
npm run seed
```

The command upserts records by stable keys and does not clear collections. It is never run as part of install, server startup, or deployment.

### 3. Next.js client

In another terminal:

```powershell
cd client
npm install
npm run dev
```

The client runs at `http://localhost:3000`. Its `.env.local` points to `http://localhost:4000/api`. Converted screens use file-based routes under `client/app/`; sign-in uses the backend session endpoint and dashboard access is gated by the session cookie. Screens still use local sample data and are not yet wired to fetch the stored datasets.

## Vercel projects

Deploy these as two separate Vercel projects:

1. Backend project Root Directory: `backend`. Configure `MONGODB_URI`, `CLIENT_ORIGIN`, and `NODE_ENV=production` in Vercel settings.
2. Client project Root Directory: `client`. Configure `NEXT_PUBLIC_API_BASE_URL` to the backend deployment's API base URL.

Do not commit `.env.local` or production credentials. `.env.example` files document the required variables.

## Reference material

The case study and supplied Vite/React demo are stored in `demo/` for local analysis. Their data is copied into versionable seed snapshots in `backend/seed-data/`. The sample data is illustrative; live SharePoint, Google Drive, and network share connections are not configured yet. User accounts are provisioned through the backend, and public registration is disabled.
