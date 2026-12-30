import { defineConfig } from 'vitest/config';

/** Same limity czasu, po kolei. Zwykłe `npm run test` je pomija. */
export default defineConfig({
  test: {
    include: ['pakiety/*/testy/**/*.test.ts'], environment: 'node', testTimeout: 30_000,
    env: { SZYBKOSC: '1' }, testNamePattern: /\d+ ms\b/, fileParallelism: false,
  },
});
