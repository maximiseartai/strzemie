import { defineConfig } from 'vitest/config';

import { ustapEkranowi } from './narzedzia/ustap-ekranowi.ts';
import { USTAWIENIA_TESTOW } from './narzedzia/vitest/ustawienia.ts';

ustapEkranowi();

export default defineConfig({
  test: {
    ...USTAWIENIA_TESTOW,
    setupFiles: [...USTAWIENIA_TESTOW.setupFiles],
    include: ['pakiety/*/testy/**/*.test.ts', 'aplikacja/*/testy/**/*.test.ts', 'narzedzia/testy/**/*.test.ts'],
  },
});
