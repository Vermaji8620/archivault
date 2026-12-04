import dotenv from 'dotenv';
import path from 'node:path';

// Vercel injects environment variables directly. Locally load only .env.local;
// shell/deployment values take precedence over entries in this file.
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
