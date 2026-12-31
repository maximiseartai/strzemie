import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { pierwszy } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { ramaZZajec } from '../../../pakiety/metody/testy/losowe-ramy.ts';
import { losowe } from '../../../pakiety/silnik/testy/pomoc.ts';
import NaciskNaGrunt from '../src/nacisk/index.tsx';
import { PRZYKLADY, useNacisk, type StanNacisku } from '../src/nacisk/stan.ts';
import Przemieszczenia from '../src/przemieszczenia/index.tsx';
import { usePrzemieszczenia, type Metoda } from '../src/przemieszczenia/stan.ts';
import StanNaprezenia from '../src/tensor/index.tsx';
import { useTensor, type StanTensora } from '../src/tensor/stan.ts';
import { DostawcaDymkow } from '../src/ui/index.tsx';
import { drzewoHtml } from './html-do-drzewa.ts';
import { resztki, zestawienia, type Zestawienie } from './zestawienia.ts';

const NAJMNIEJ_ZESTAWIEN: Record<Metoda, number> = {
  wewnetrzne: 40, punkt: 10, sily: 3, przemieszczenia: 40, macierzowa: 60, nosnosc: 3, drgania: 60, masaPretow: 20, statecznosc: 10, linie: 80, wzajemnosc: 15, ugiecie: 0, luk: 4, wypadkowa: 10, tarcze: 5, plytaKolowa: 5,
};

const METODY = ['wewnetrzne', 'punkt', 'sily', 'przemieszczenia', 'macierzowa', 'nosnosc', 'drgania', 'masaPretow', 'statecznosc', 'linie', 'wzajemnosc', 'ugiecie', 'luk', 'wypadkowa', 'tarcze', 'plytaKolowa'] as const satisfies (keyof typeof NAJMNIEJ_ZESTAWIEN)[];

const ZIARNA = [1, 2, 5, 10, 12];

const zKresek = (html: string): Zestawienie[] => zestawienia(drzewoHtml(html));

const WSZYSTKO_OTWARTE = { includes: () => true, filter: () => [] };

const narysuj = (Ekran: ComponentType): string => {
  Object.assign(usePrzemieszczenia.getInitialState(), { otwarte: WSZYSTKO_OTWARTE });

  return renderToStaticMarkup(createElement(DostawcaDymkow, null, createElement(Ekran)));
};

const opisyResztek = (z: readonly Zestawienie[]): string[] => z.flatMap((q) => resztki(q).map((v) => `${q.gdzie}: ${v}`));

function ekran(metoda: Metoda, ziarno: number): string {
  const uklad = ramaZZajec(ziarno);

  Object.assign(usePrzemieszczenia.getInitialState(), {
    metoda, zrodlo: 'rama', kopia: { uklad, temperatury: null }, punkt: { pret: pierwszy(uklad.prety, 'pręt').id, x: 0.7 },
  });

  return narysuj(Przemieszczenia);
}

describe('liczba pomijalna wobec reszty zestawienia pokazuje się jako 0', () => {
  it.each(METODY)('%s: na losowych ramach żadna tabela, macierz, równanie ani rysunek nie ma resztki', (metoda) => {
    const wszystkie = ZIARNA.flatMap((ziarno) => zKresek(ekran(metoda, ziarno)).map((q) => ({ ...q, gdzie: `rama ${ziarno}, ${q.gdzie}` })));

    expect(wszystkie.filter(({ liczby }) => liczby.length > 1).length).toBeGreaterThanOrEqual(NAJMNIEJ_ZESTAWIEN[metoda]);
    expect(opisyResztek(wszystkie)).toEqual([]);
  });

  it.each([1, 2, 3, 4, 5, 6])('stan naprężenia nr %i, przed obrotem do osi głównych i po nim', (ziarno) => {
    const { los } = losowe(ziarno);
    const skladowa = (): number => (los() < 0.3 ? 0 : Math.round(200 * los() - 100));
    const naprezeniaMPa = { 11: skladowa(), 22: skladowa(), 33: skladowa(), 12: skladowa(), 13: skladowa(), 23: skladowa() };

    const stany: Partial<StanTensora>[] = [0, 1].flatMap((drogaDoGlownych) => (['kostka', 'plaszczyzna'] as const).map((spojrzenie) => ({ naprezeniaMPa, drogaDoGlownych, spojrzenie })));

    const wszystkie = stany.flatMap((stan) => {
      Object.assign(useTensor.getInitialState(), stan);

      return zKresek(narysuj(StanNaprezenia));
    });

    expect(wszystkie.length).toBeGreaterThan(20);
    expect(opisyResztek(wszystkie)).toEqual([]);
  });

  it.each(Object.values(PRZYKLADY))('nacisk na grunt: $nazwa', ({ fundament }) => {
    const wszystkie = (['nacisk', 'szerokosc', 'sily'] as const satisfies StanNacisku['szukane'][]).flatMap((szukane) => {
      Object.assign(useNacisk.getInitialState(), { fundament, szukane });

      return zKresek(narysuj(NaciskNaGrunt));
    });

    expect(wszystkie.length).toBeGreaterThan(10);
    expect(opisyResztek(wszystkie)).toEqual([]);
  });

  it.each([
    ['w kolumnie tabeli', '<table><tr><th>X</th></tr><tr><td>4,25</td></tr><tr><td>−0,000000012</td></tr></table>'],
    ['w macierzy', '<annotation>\\begin{bmatrix}333{,}9 & -0{,}000063 \\\\ 1 & 2\\end{bmatrix}</annotation>'],
    ['w samotnym wyniku', '<annotation>X_{1} = -0{,}000000012</annotation>'],
    ['w równaniu linii', '<annotation>\\text{p8},\\; 0 \\le x \\le 4:\\quad X_{8} = 0{,}5\\,x + 0{,}0000001\\,x^2</annotation>'],
    ['na rysunku', '<svg aria-label="M"><text>12,5</text><text>0,000001</text></svg>'],
  ])('resztkę %s sprawdzenie widzi', (_, html) => {
    expect(zKresek(html).flatMap(resztki)).toHaveLength(1);
  });

  it.each([
    ['mała liczba obok dużej o innej jednostce', '<annotation>\\begin{bmatrix}4\u202f500\u202f000 & 0{,}4\\end{bmatrix}</annotation>'],
    ['mały składnik dużej sumy', '<table><tr><th>mm</th></tr><tr><td>8,25</td></tr><tr><td>0,0001</td></tr></table>'],
  ])('%s zostaje', (_, html) => {
    expect(zKresek(html).flatMap(resztki)).toEqual([]);
  });
});
