import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { czasyZDziennika, PLIK_CZASOW, RODZAJE } from './czasy.ts';
import { testyZDziennika } from './dziennik-e2e.ts';
import { GITHUB, toKandydat } from './github.ts';
import { mediana, type Czasy } from './podzial.ts';
import { PROJEKTY_E2E } from './podzial-e2e.ts';

const ILE_PRZEBIEGOW = 5;

function typowe(zmierzone: readonly { readonly nazwa: string; readonly czasS: number }[]): Czasy {
  const wedlugNazwy = [...Map.groupBy(zmierzone, ({ nazwa }) => nazwa)].toSorted(([a], [b]) => (a < b ? -1 : 1));

  return Object.fromEntries(wedlugNazwy.map(([nazwa, czasy]) => [nazwa, Math.round(mediana(czasy.map(({ czasS }) => czasS)) * 10) / 10]));
}

function zapisz(plik: string, dane: Readonly<Record<string, Czasy>>): void {
  writeFileSync(plik, `${JSON.stringify(dane, null, 2)}\n`);
  console.log(Object.entries(dane).map(([rodzaj, czasy]) => `${rodzaj}: ${Object.keys(czasy).length}`).join(', '));
}

const wskazane = process.argv.slice(2).map(Number);

const przebiegi = wskazane.length > 0 ? wskazane : (await GITHUB.przebiegi('status=completed')).filter(toKandydat).slice(0, ILE_PRZEBIEGOW).map(({ id }) => id);

const dzienniki = await Promise.all(przebiegi.map((id) => GITHUB.dziennik(id)));

const e2e = dzienniki.flatMap(testyZDziennika).filter(({ znak }) => znak !== '✘');

const pliki = dzienniki.flatMap(czasyZDziennika);

zapisz(join(import.meta.dirname, 'czasy-e2e.json'), Object.fromEntries(PROJEKTY_E2E.map((projekt) => [projekt, typowe(e2e.filter((test) => test.projekt === projekt))])));

zapisz(PLIK_CZASOW, Object.fromEntries(RODZAJE.map((rodzaj) => [rodzaj, typowe(pliki.filter((plik) => plik.rodzaj === rodzaj))])));
