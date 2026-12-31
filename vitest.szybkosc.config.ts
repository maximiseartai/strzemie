import { defineConfig } from 'vitest/config';

import { USTAWIENIA_TESTOW } from './narzedzia/vitest/ustawienia.ts';

export default defineConfig({
  test: {
    ...USTAWIENIA_TESTOW,
    setupFiles: [],
    include: ['pakiety/*/testy/**/*.test.ts'],
    env: { SZYBKOSC: '1' },
    testNamePattern: /\d+ ms\b/,
    fileParallelism: false,
  },
});
