import { defineConfig } from 'vitest/config';

import { ustapEkranowi } from './narzedzia/ustap-ekranowi.ts';
import { zatrzymajCalyZestaw } from './narzedzia/vitest/caly-zestaw.ts';
import { USTAWIENIA_TESTOW } from './narzedzia/vitest/ustawienia.ts';

ustapEkranowi();

const PLIKI_TESTOW = ['pakiety/*/testy/**/*.test.ts', 'aplikacja/*/testy/**/*.test.ts', 'narzedzia/testy/**/*.test.ts'];

zatrzymajCalyZestaw(PLIKI_TESTOW);

export default defineConfig({
  test: {
    ...USTAWIENIA_TESTOW,
    setupFiles: [...USTAWIENIA_TESTOW.setupFiles],
    include: PLIKI_TESTOW,
  },
});
