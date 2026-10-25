import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Must be set before api/lib/prisma.ts is imported, so it lives here, not in a setup file
    env: { DATABASE_URL: 'file:./test.db', NODE_ENV: 'test' },
    globalSetup: ['tests/global-setup.ts'],
    // One SQLite file shared by all tests
    fileParallelism: false,
    testTimeout: 30000,
  },
});
