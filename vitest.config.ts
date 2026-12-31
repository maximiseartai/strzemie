import { defineConfig } from 'vitest/config';

import { USTAWIENIA_TESTOW } from './narzedzia/vitest/ustawienia.ts';

export default defineConfig({
  test: {
    ...USTAWIENIA_TESTOW,
    setupFiles: [...USTAWIENIA_TESTOW.setupFiles],
    include: ['pakiety/*/testy/**/*.test.ts', 'aplikacja/*/testy/**/*.test.ts', 'narzedzia/testy/**/*.test.ts'],
  },
});
