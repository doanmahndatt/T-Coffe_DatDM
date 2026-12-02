import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Local runs read DATABASE_URL from the repo .env; CI sets it in the environment.
if (!process.env.DATABASE_URL && existsSync('../../.env')) process.loadEnvFile('../../.env');

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    // Integration tests share one test database.
    fileParallelism: false,
    env: {
      AUTH_JWT_SECRET: 'test-secret-test-secret-test-secret-0123456789',
    },
  },
});
