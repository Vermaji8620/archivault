# ArchiVault client

Next.js App Router project, kept separate from the Node.js backend for independent Vercel deployment. The supplied overview, search, documents, sources, analytics, team, settings, and sign-in screens have been moved into file-based routes and share the original responsive layouts, theme, charts, and sample interactions.

Screens still use the supplied sample data. Email/password sign-in uses the backend session API, dashboard routes check the HTTP-only session, and data API routes are protected by the backend. Accounts are provisioned privately through the backend command; public registration, password reset email, and Google/Microsoft OAuth are not configured.

## Local setup

1. Install Node.js 20.9 or newer.
2. From `client`, run `npm install`.
3. Set `NEXT_PUBLIC_API_BASE_URL` in `.env.local` (default: `http://localhost:4000/api`). Next.js proxies browser `/api/*` requests to this backend URL so the session cookie remains first-party.
4. Start with `npm run dev`, then open `http://localhost:3000`.

For Vercel, create a separate project with Root Directory `client`. Set `NEXT_PUBLIC_API_BASE_URL` to the deployed backend API base URL. This variable is public by design and must not contain secrets. Set the backend `CLIENT_ORIGIN` to the deployed client URL.
