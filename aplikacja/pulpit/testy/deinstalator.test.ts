import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { expect, it } from 'vitest';

import { sciezkaPlikuAgenta, sciezkaTokenu } from '../../serwer/src/agent/plik.ts';
import { katalogDanych } from '../src/dane.ts';

const INSTALATOR = readFileSync(join(import.meta.dirname, '../zasoby/instalator.nsh'), 'utf8');

const DOM = resolve('dom-studenta');

const APPDATA = resolve('appdata-studenta');

it('deinstalator kasuje token agenta tam, gdzie program naprawdę go trzyma', () => {
  const kasowane = [...INSTALATOR.matchAll(/^\s*Delete "(.+)"$/gmu)].map(([, sciezka = '']) => resolve(sciezka.replace('$PROFILE', DOM).replace('$APPDATA', APPDATA).replaceAll('\\', '/')));

  const dane = katalogDanych('win32', { APPDATA }, DOM);

  expect(kasowane.toSorted()).toEqual([sciezkaPlikuAgenta(dane), sciezkaTokenu(dane)].toSorted());
});
