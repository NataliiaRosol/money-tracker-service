import { createApp } from './app.js';
import { env } from './config/env.js';
import cron from 'node-cron';
import { cleanupExpired } from './jobs/cleanup.js';
import { resetDemo } from './jobs/demo.js';
import { refreshExchangeRates } from './jobs/exchangeRates.js';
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

function runExchangeRates() {
  // warn, not error: NBU being down is expected now and then, and requests keep the last saved rates
  refreshExchangeRates().catch((err) => logger.warn({ err }, 'Exchange rates update failed'));
}

function runDemoReset() {
  resetDemo().catch((err) => logger.error({ err }, 'Demo reset failed'));
}

const app = createApp();

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'Server is running');
  runCleanup(); // on start too: the server may have been down at night
  cron.schedule('0 4 * * *', runCleanup, { timezone: 'Europe/Kyiv' });
  runExchangeRates(); // on start too: a new database has no rates, and the server may have been down for days
  cron.schedule('5 * * * *', runExchangeRates, { timezone: 'Europe/Kyiv' }); // every hour at :05
  if (env.DEMO_ENABLED) {
    runDemoReset(); // on start too: creates the demo user on the first run
    cron.schedule('10 4 * * *', runDemoReset, { timezone: 'Europe/Kyiv' });
  }
});
