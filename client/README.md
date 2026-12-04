# ArchiVault client

Next.js App Router project, kept separate from the Node.js backend for independent Vercel deployment. Route folders use file-based `page.tsx` files. The current pages are setup placeholders; the supplied React demo screens will be converted and connected in the frontend phase.

## Local setup

1. Install Node.js 20.9 or newer.
2. From `client`, run `npm install`.
3. Set `NEXT_PUBLIC_API_BASE_URL` in `.env.local` (default: `http://localhost:4000/api`).
4. Start with `npm run dev`, then open `http://localhost:3000`.

For Vercel, create a separate project with Root Directory `client`. Set `NEXT_PUBLIC_API_BASE_URL` to the deployed backend API base URL. This variable is public by design and must not contain secrets.
