import '../src/config/env.js';
import app from '../src/app.js';
import { connectDatabase, closeDatabase } from '../src/config/database.js';

const port = Number(process.env.PORT || 4000);

try {
  await connectDatabase();
  const server = app.listen(port, () => console.log(`ArchiVault API listening on http://localhost:${port}`));

  const shutdown = async () => {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  console.error(`Could not start ArchiVault API: ${error.message}`);
  process.exitCode = 1;
}
