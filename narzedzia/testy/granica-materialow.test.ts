import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { GRANICA_MATERIALOW, pozaGranica, WEJSCIE } from '../lint/granica-materialow.ts';

const sprawdz = (pliki: Record<string, string>) => pozaGranica(Object.keys(pliki), (plik) => pliki[plik] ?? '').map(({ plik, linia, regula }) => ({ plik, linia, regula }));

const KLOCKI = 'pakiety/silnik/src/przekroj/klocki.ts';

it.each([
  ['wprost', { [WEJSCIE]: "export { fcd } from './sgn/wspolne.ts';\n" }, WEJSCIE, 1],
  ['przez wspólny plik', { [WEJSCIE]: "export { a } from './przekroj/klocki.ts';\n", [KLOCKI]: "import { x } from './kontur.ts';\nimport {\n  pl,\n} from '../sgn/wspolne.ts';\n" }, KLOCKI, 4],
  ['przez nowy plik obok wspólnych', { [WEJSCIE]: "export * from './nowy-zelbet.ts';\n" }, WEJSCIE, 1],
  ['przez import, z którego zostały same typy', { [WEJSCIE]: "import { type Model } from './model.ts';\n" }, WEJSCIE, 1],
  ['importem w biegu', { [WEJSCIE]: "export const f = () => import('./model.ts');\n" }, WEJSCIE, 1],
])('zatrzymuje żelbet we wspólnej części: %s', (_, pliki, plik, linia) => {
  expect(sprawdz(pliki)).toEqual([{ plik, linia, regula: GRANICA_MATERIALOW }]);
});

it.each(["import { zbudujModel } from '@strzemie/silnik';", "import type { Model } from '@strzemie/silnik';", "import { policzUklad } from '@strzemie/uklady';", "export * from '@strzemie/silnik/dane/przyklady.ts';"])('pakiet stali nie weźmie żelbetu: %s', (wiersz) => {
  expect(sprawdz({ 'pakiety/stal/src/zginanie.ts': `${wiersz}\n` })).toHaveLength(1);
});

it('przepuszcza typy, wspólne pliki i jedyne wejście', () => {
  expect(sprawdz({
    [WEJSCIE]: "import type { Uwaga } from './wyniki.ts';\nexport { a } from './przekroj/klocki.ts';\nexport { z } from './zapis.ts';\n",
    'pakiety/drewno/src/zginanie.ts': "import { NORMY } from '@strzemie/silnik/wspolne';\n",
    'pakiety/uklady/src/slup.ts': "import { zbudujModel } from '@strzemie/silnik';\n",
  })).toEqual([]);
});

it('wspólna część silnika nie sięga dziś do żelbetu', () => {
  expect(pozaGranica([WEJSCIE], (plik) => readFileSync(plik, 'utf8'))).toEqual([]);
});
