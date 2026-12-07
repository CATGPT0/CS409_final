import { env, assertEnv } from './config/env.js';
import { connectDB, disconnectDB } from './db.js';
import { createApp } from './app.js';
import { loadDemoOffset } from './utils/clock.js';

async function main() {
  assertEnv();
  await connectDB();
  await loadDemoOffset();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[server] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    server.close();
    await disconnectDB().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[server] failed to start:', err.message);
  process.exit(1);
});
