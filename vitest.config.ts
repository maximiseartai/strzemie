import { defineConfig } from 'vitest/config';

import { ustapEkranowi } from './narzedzia/ustap-ekranowi.ts';
import { niePuszczajTutajGdyGitHubSzybszy, PLIKI_TESTOW } from './narzedzia/vitest/gdzie-szybciej.ts';
import { USTAWIENIA_TESTOW } from './narzedzia/vitest/ustawienia.ts';

ustapEkranowi();

await niePuszczajTutajGdyGitHubSzybszy();

export default defineConfig({
  test: {
    ...USTAWIENIA_TESTOW,
    setupFiles: [...USTAWIENIA_TESTOW.setupFiles],
    include: PLIKI_TESTOW,
  },
});
