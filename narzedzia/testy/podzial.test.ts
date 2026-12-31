import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { SPRAWDZENIA } from '../bramka/sprawdzenia.ts';
import { CZASY, czasyZDziennika, wierszCzasu } from '../ci/czasy.ts';
import { czasCzesci, podziel, wczytajCzesc, zCzasem, type Czasy } from '../ci/podzial.ts';
import { PRZEGLADAREK_NARAZ, type CzasyE2e } from '../ci/podzial-e2e.ts';
import { PROCESOW_VITESTA } from '../ci/testy.ts';
import { PROB_NARAZ_NA_GITHUBIE } from '../modele/tlc.ts';
import { POROWNAN_NARAZ_NA_GITHUBIE } from '../../weryfikacja/wszystkie.ts';

const KORZEN = join(import.meta.dirname, '../..');

const NAJDLUZSZY_KROK_S = 65;

const NAJDLUZSZY_KROK_POMIARU_S = 75;

const E2E: CzasyE2e = JSON.parse(readFileSync(join(KORZEN, 'narzedzia/ci/czasy-e2e.json'), 'utf8'));

const DZIELONE: readonly { readonly id: string; readonly czasy: Czasy; readonly naraz: number; readonly najwyzejS?: number }[] = [
  { id: 'e2e', czasy: E2E['chromium'] ?? {}, naraz: PRZEGLADAREK_NARAZ },
  { id: 'testy', czasy: CZASY.testy, naraz: PROCESOW_VITESTA },
  { id: 'modele', czasy: CZASY.modele, naraz: PROB_NARAZ_NA_GITHUBIE },
  { id: 'weryfikacja', czasy: CZASY.porownania, naraz: POROWNAN_NARAZ_NA_GITHUBIE },
  { id: 'szybkosc', czasy: CZASY.szybkosc, naraz: 1, najwyzejS: NAJDLUZSZY_KROK_POMIARU_S },
];

function ileCzesci(id: string): number {
  const github = SPRAWDZENIA.find((sprawdzenie) => sprawdzenie.id === id)?.github;

  return github !== undefined && 'czesci' in github ? github.czesci : 0;
}

describe('podział pracy na maszyny', () => {
  it.each(DZIELONE)('$id: najdłuższa część mieści się w budżecie', ({ id, czasy, naraz, najwyzejS = NAJDLUZSZY_KROK_S }) => {
    const czesci = podziel(zCzasem(Object.keys(czasy), czasy), ileCzesci(id), naraz);

    const najdluzsza = czesci
      .map((nazwy) => ({ czasS: Math.round(czasCzesci(nazwy.map((nazwa) => czasy[nazwa] ?? 0), naraz)), nazwy }))
      .toSorted((a, b) => b.czasS - a.czasS)
      .at(0);

    expect(najdluzsza, `Dołóż części w sprawdzenia.ts i sprawdz.yml albo podziel to, co trwa najdłużej.`).toSatisfy(({ czasS }: { readonly czasS: number }) => czasS <= najwyzejS);
  });

  it.each([1, 3, 8, 40])('przy %i częściach każda praca, także nowa bez czasu, trafia do dokładnie jednej', (ile) => {
    const nazwy = [...Object.keys(CZASY.testy), 'nowy.test.ts'];

    expect(podziel(zCzasem(nazwy, CZASY.testy), ile, PROCESOW_VITESTA).flat().toSorted()).toEqual(nazwy.toSorted());
  });

  it('każde porównanie z katalogu weryfikacja leży tam, gdzie szuka go podział', () => {
    expect(globSync('**/porownaj*.ts', { cwd: join(KORZEN, 'weryfikacja') }).toSorted()).toEqual(globSync('{,*/}porownaj*.ts', { cwd: join(KORZEN, 'weryfikacja') }).toSorted());
  });

  it.each(['0/4', '5/4', '2', 'x/4', ''])('zła część „%s” to błąd, a nie pusta praca', (czesc) => {
    expect(() => wczytajCzesc(czesc)).toThrow('numer/ile');
  });

  it('czas zapisany w dzienniku GitHuba wraca z niego bez zmian', () => {
    const wiersz = `Szybkość, część 4\tnpm run bramka\t2026-12-31T07:34:46.1Z ${wierszCzasu('szybkosc', 'siły całej hali 27 × 18 m: stany', 12.34)}`;

    expect(czasyZDziennika(wiersz)).toEqual([{ rodzaj: 'szybkosc', nazwa: 'siły całej hali 27 × 18 m: stany', czasS: 12.3 }]);
  });
});
