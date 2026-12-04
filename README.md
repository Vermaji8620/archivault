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

Set `MONGODB_URI` in `backend/.env.local` (or copy `.env.example` to `.env.local`). The checked-in example uses a local MongoDB URI. Start the API with:

```powershell
npm run dev
```

The API runs at `http://localhost:4000`. Check process liveness at `/api/health/live` and Mongo connectivity at `/api/health`.

### 2. Seed data (run only when ready)

The data snapshots are in `backend/seed-data/`, split by type. They include all sample data and page-level datasets collected from the supplied reference, including static display data, chart samples, app defaults, and dynamic-style records. To write the snapshots to MongoDB, run this yourself from `backend` after setting `MONGODB_URI`:

```powershell
npm run seed
```

The command upserts records by stable keys and does not clear collections. It is never run as part of install, server startup, or deployment. **No database commands or seed operations have been run during this setup.**

### 3. Next.js client

In another terminal:

```powershell
cd client
npm install
npm run dev
```

The client runs at `http://localhost:3000`. Its `.env.local` points to `http://localhost:4000/api`. Converted screens use file-based routes under `client/app/` and keep the original sample data and interactions. Backend data fetching and real authentication are not wired into the screens yet.

## Vercel projects

Deploy these as two separate Vercel projects:

1. Backend project Root Directory: `backend`. Configure `MONGODB_URI`, `CLIENT_ORIGIN`, and `NODE_ENV=production` in Vercel settings.
2. Client project Root Directory: `client`. Configure `NEXT_PUBLIC_API_BASE_URL` to the backend deployment's API base URL.

Do not commit `.env.local` or production credentials. `.env.example` files document the required variables.

## Reference material

The case study and supplied Vite/React demo are stored in `demo/` for local analysis. Their data is copied into versionable seed snapshots in `backend/seed-data/`. The sample data is illustrative; live SharePoint, Google Drive, network shares, authentication, and protected routes have not been configured yet.
