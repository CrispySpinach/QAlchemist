import { defineConfig } from 'vitest/config';
// fileParallelism: false — suites share one database and each cleans shared tables
// in beforeAll; parallel runs would delete rows mid-test of another suite.
export default defineConfig({ test: { setupFiles: ['./tests/setup.ts'], fileParallelism: false, include: ['tests/**/*.test.ts'] } });
