import { expect, it } from 'vitest';

import { zZaleznymi } from '../lint/zalezne.ts';

const REPO = new Map(Object.entries({
  'pakiety/silnik/package.json': '{}',
  'pakiety/silnik/src/podpory.ts': 'export const podpora = 1;',
  'pakiety/silnik/src/index.ts': "export * from './podpory.ts';",
  'pakiety/strop/package.json': '{}',
  'pakiety/strop/src/zebranie.ts': "import { podpora } from '@strzemie/silnik';",
  'aplikacja/web/package.json': '{}',
  'aplikacja/web/src/api/praca.ts': "import type { Zebranie } from '@strzemie/strop/zebranie';",
  'aplikacja/web/src/api/zapis.ts': "import { praca } from './praca.ts';\nconst leniwie = () => import('../ekran.tsx');",
  'aplikacja/web/src/ekran.tsx': 'export const ekran = 1;',
  'aplikacja/web/src/watek.ts': 'export const watek = 1;',
  'aplikacja/web/src/pyta.ts': "import Watek from './watek.ts?worker&inline';",
  'aplikacja/web/src/obcy.ts': "import { create } from 'zustand';",
  'narzedzia/poza-typami.mjs': "import { podpora } from '../pakiety/silnik/src/podpory.ts';",
}));

const zalezneOd = (...zmienione: readonly string[]): string[] => [...zZaleznymi(new Set(zmienione), [...REPO.keys()], (plik) => REPO.get(plik) ?? '')].toSorted();

it('zmiana w silniku dochodzi przez pakiety do plików, które go wprost nie importują, a skrypt poza projektem typów zostaje', () => {
  expect(zalezneOd('pakiety/silnik/src/podpory.ts')).toEqual([
    'aplikacja/web/src/api/praca.ts', 'aplikacja/web/src/api/zapis.ts', 'pakiety/silnik/src/index.ts', 'pakiety/silnik/src/podpory.ts', 'pakiety/strop/src/zebranie.ts',
  ]);
});

it('widzi import leniwy i wątek', () => {
  expect(zalezneOd('aplikacja/web/src/ekran.tsx')).toEqual(['aplikacja/web/src/api/zapis.ts', 'aplikacja/web/src/ekran.tsx']);
  expect(zalezneOd('aplikacja/web/src/watek.ts')).toEqual(['aplikacja/web/src/pyta.ts', 'aplikacja/web/src/watek.ts']);
});

it('plik, od którego nic nie zależy, zostaje sam', () => {
  expect(zalezneOd('aplikacja/web/src/obcy.ts')).toEqual(['aplikacja/web/src/obcy.ts']);
});
