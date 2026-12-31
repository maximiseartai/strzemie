import { resolve } from 'node:path';

export const REPO = resolve(import.meta.dirname, '../../..');

export const SERWER_TESTOW = resolve(REPO, 'aplikacja/web/dist-testy/serwer.mjs');
