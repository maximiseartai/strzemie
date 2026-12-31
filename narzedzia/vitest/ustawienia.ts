import { join } from 'node:path';

export const NAJDLUZSZY_TEST_MS = 10_000;

const ZAWIESZONY_PO_MS = 150_000;

export const USTAWIENIA_TESTOW = {
  environment: 'node',
  testTimeout: ZAWIESZONY_PO_MS,
  hookTimeout: ZAWIESZONY_PO_MS,
  setupFiles: [join(import.meta.dirname, 'start.ts')],
} as const;
