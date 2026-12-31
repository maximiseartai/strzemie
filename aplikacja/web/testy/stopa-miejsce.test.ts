import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import type { Uklad } from '@strzemie/uklady';

import { policzona, startowaStopa, stopaZ, ustawBok, ustawMimosrod, ustawWysokosc, zmienElement } from '../src/stopa/model.ts';
import { odpowiedz } from '../src/stopa/slowa.ts';

const ZNAKOW_W_WIERSZU = { naglowek: 22, tekst: 38 } as const;

const WYSOKOSC_WIERSZA_PX = { naglowek: 1.15 * 28, tekst: 1.5 * 16 } as const;

const arkusz = readFileSync(new URL('../src/uklad/pasek.module.css', import.meta.url), 'utf8');

const wierszyPodZdaniem = Number(/\.zdania\[data-miejsce='stopa'\] \{\s*--wiersze-pod: (\d+);/.exec(arkusz)?.[1]);

function wierszy(tekst: string, rodzaj: keyof typeof ZNAKOW_W_WIERSZU): number {
  let [ile, wTym] = [1, 0];

  for (const { length } of tekst.split(' ')) {
    const zeSpacja = wTym === 0 ? length : wTym + 1 + length;
    const nowy = zeSpacja > ZNAKOW_W_WIERSZU[rodzaj];
    ile += nowy ? 1 : 0;
    wTym = nowy ? length : zeSpacja;
  }

  return ile;
}

const wysokosc = (naglowek: number, tekst: number): number => naglowek * WYSOKOSC_WIERSZA_PX.naglowek + tekst * WYSOKOSC_WIERSZA_PX.tekst;

const zGruntem = (q: number) => (u: Uklad): Uklad => zmienElement(u, { grunt: { rodzaj: 'opor', q, wartosc: 'obliczeniowy' } });

const zPretami = (liczba: number, srednica: number) => (u: Uklad): Uklad => {
  const { stopa } = stopaZ(u);

  return zmienElement(u, { stopa: { ...stopa, zbrojenie: { ...stopa.zbrojenie, L: { liczba, srednica }, B: { liczba, srednica } } } });
};

const GRUNTY = [40, 300, 2000].map(zGruntem);

const BOKI = [1, 2.6, 5].map((bok) => (u: Uklad) => ustawBok(ustawBok(u, 'L', bok, 0), 'B', bok, 0));

const WYSOKOSCI = [0.2, 0.5, 1.2].map((h) => (u: Uklad) => ustawWysokosc(u, h, 0));

const MIMOSRODY = [0, 0.5, 1.2].map((e) => (u: Uklad) => ustawMimosrod(u, 0, { L: e, B: 0 }));

const PRETY = [zPretami(2, 8), zPretami(14, 16), zPretami(60, 32)];

it('każde zdanie o stopie mieści się w miejscu, które na nie czeka, więc pola pod nim stoją', () => {
  const odpowiedzi = GRUNTY.flatMap((g) => BOKI.flatMap((b) => WYSOKOSCI.flatMap((h) => MIMOSRODY.flatMap((e) => PRETY.map((p) => odpowiedz(policzona(p(e(h(b(g(startowaStopa())))))))))))).filter(({ blad }) => !blad);
  const zaDlugie = odpowiedzi.filter(({ zdanie, pod }) => wysokosc(wierszy(zdanie, 'naglowek'), wierszy(pod, 'tekst')) > wysokosc(2, wierszyPodZdaniem));

  expect(new Set(odpowiedzi.map(({ zdanie }) => zdanie)).size).toBeGreaterThan(7);
  expect([...new Set(zaDlugie.map(({ zdanie, pod }) => `${zdanie}: ${pod}`))]).toEqual([]);
});
