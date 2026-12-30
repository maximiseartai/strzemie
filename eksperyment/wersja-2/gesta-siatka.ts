/**
 * Czy różnica w ugięciu to błąd wzoru, czy siatki silnika. Silnik dodaje stację w każdym miejscu, w którym zaczyna się obciążenie,
 * więc to samo obciążenie podane w kawałkach daje ten sam silnik z gęstszą siatką.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analizuj } from '@strzemie/silnik';
import { csvNaRekordy } from '@strzemie/zestaw';
import type { Belka } from '../../pakiety/uproszczony/src/szybki.ts';
import { jakWPierwszymEtapie, KATALOG, naBelke } from './miernik.ts';
import { naProjekt } from './rozszerzenia.ts';

export function ugiecieZGestejSiatki(b: Belka, kawalkow = 960): number {
  const p = naProjekt(b);
  const [q] = p.obciazenia;
  if (q?.rodzaj !== 'liniowe') throw new Error('Obciążenie ma być równomierne.');
  const L = p.belka.dlugosc;
  const wynik = analizuj({ ...p, obciazenia: Array.from({ length: kawalkow }, (_, i) => ({ ...q, id: `q-${i}`, x1: (L * i) / kawalkow, x2: (L * (i + 1)) / kawalkow })) }, { pelzanieLiniowe: true });
  if (!wynik.ok) throw new Error('Silnik nie policzył belki.');
  return wynik.analiza.sprawdzenia.find((s) => s.id === 'sgu-ugiecie-1')!.wartosc;
}

/** Pięć belek z testu o największej różnicy w ugięciu. `node eksperyment/wersja-2/gesta-siatka.ts` zapisuje wyniki/siatka.json. */
if (import.meta.main) {
  const rekordy = csvNaRekordy(readFileSync(join(KATALOG, 'zbiory', 'testowy.csv'), 'utf8'));
  const wynik = rekordy.map((r) => ({ id: r.id, belka: naBelke(r), silnik: r.f_mm, wzor: jakWPierwszymEtapie(naBelke(r)).f! }))
    .sort((a, b) => Math.abs(b.wzor / b.silnik - 1) - Math.abs(a.wzor / a.silnik - 1)).slice(0, 5)
    .map(({ belka, ...w }) => ({ ...w, gesta: ugiecieZGestejSiatki(belka) }));
  writeFileSync(join(KATALOG, 'wyniki', 'siatka.json'), `${JSON.stringify(wynik, null, 1)}\n`);
  console.log(wynik);
}
