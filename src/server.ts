import { createApp } from './app.js';
import { env } from './config/env.js';
import cron from 'node-cron';
import { cleanupExpired } from './jobs/cleanup.js';
import { logger } from './lib/logger.js';

// the last resort: log what nothing else caught
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception, shutting down');
  process.exit(1); // the process state is unknown after this, keeping it alive is unsafe
});

function runCleanup() {
  // an unhandled rejection would crash the whole server
  cleanupExpired().catch((err) => logger.error({ err }, 'Cleanup failed'));
}

const app = createApp();

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'Server is running');
  runCleanup(); // on start too: the server may have been down at night
  cron.schedule('0 4 * * *', runCleanup, { timezone: 'Europe/Kyiv' });
});
