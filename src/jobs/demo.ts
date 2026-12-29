import { logger } from '../lib/logger.js';
import { resetDemoUser } from '../modules/demo/demo.service.js';

export async function resetDemo() {
  await resetDemoUser();
  logger.info('Demo user reset');
}
