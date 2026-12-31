import { existsSync } from 'node:fs';

import { expect, it } from 'vitest';

import { JADRA, wolnoWJadrze, type Jadro } from '../lint/jadra.ts';

const PLIK = 'pakiety/silnik/src/petla.ts';

const PRZYKLADOWE: readonly Jadro[] = [{ plik: PLIK, petla: 'suma po siatce', pomiar: 'płyta z otworem' }];

it('w jądrze wolno wziąć element tablicy bez sprawdzania', () => {
  expect(wolnoWJadrze(PRZYKLADOWE, PLIK, 'sily[3 * i + 1]!')).toBe(true);
});

it.each(['wynik!', 'mapa.get(id)!', 'lista.find((x) => x.id === id)!', 'lista.at(-1)!'])('w jądrze dalej nie wolno: %s', (fragment) => {
  expect(wolnoWJadrze(PRZYKLADOWE, PLIK, fragment)).toBe(false);
});

it('poza jądrem nie wolno niczego', () => {
  expect(wolnoWJadrze(PRZYKLADOWE, 'pakiety/silnik/src/inny.ts', 'sily[i]!')).toBe(false);
});

it('każde jądro istnieje i ma swój powód oraz pomiar', () => {
  for (const { plik, petla, pomiar } of JADRA) {
    expect(existsSync(plik), plik).toBe(true);
    expect(petla, plik).not.toBe('');
    expect(pomiar, plik).not.toBe('');
  }
});
