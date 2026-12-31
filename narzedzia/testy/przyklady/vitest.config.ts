import { defineConfig } from 'vitest/config';

import { USTAWIENIA_TESTOW } from '../../vitest/ustawienia.ts';

export default defineConfig({ test: { ...USTAWIENIA_TESTOW, setupFiles: [], include: ['narzedzia/testy/przyklady/dlugie-testy.ts'] } });
