import { config } from 'dotenv';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // DOTENV_PATH: env.ts imports dotenv/config, which would otherwise read .env
    env: { ...config({ path: '.env.test', quiet: true }).parsed, DOTENV_PATH: '.env.test' },
    fileParallelism: false, // integration tests share one database
  },
});
