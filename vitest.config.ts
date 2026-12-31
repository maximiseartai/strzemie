import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['pakiety/*/testy/**/*.test.ts', 'aplikacja/*/testy/**/*.test.ts', 'narzedzia/testy/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
});
