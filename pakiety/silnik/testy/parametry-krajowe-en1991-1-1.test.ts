import { expect, it } from 'vitest';

import { PARAMETRY_EN1991_1_1, POMINIETE_EN1991_1_1 } from '../src/dane/parametry-krajowe-en1991-1-1.ts';
import { alfaA, OPIS_UZYTKOWANIA } from '../src/strop/index.ts';

import { porownajPomiary } from './parametry-krajowe-pomoc.ts';

const LISTA_Z_NORMY = ['2.2(3)', '5.2.3(1) do 5.2.3(5)', '6.3.1.1', '6.3.1.2(1)P', '6.3.1.2(10)', '6.3.1.2(11)', '6.3.2.2(1)P', '6.3.2.2(3)', '6.3.3.2(1)', '6.3.4.2', '6.4(1)P'];

it('tabela PN-EN 1991-1-1 ma każdy punkt, w którym norma pozwala krajowi wybrać, i żadnego innego', () => {
  const punkty = [...Object.values(PARAMETRY_EN1991_1_1), ...POMINIETE_EN1991_1_1.flatMap(({ parametry }) => parametry)].map(({ punkt }) => punkt.replace(/ \(tablica.*$/u, ''));

  expect([...new Set(punkty)].toSorted()).toEqual(LISTA_Z_NORMY.toSorted());
});

it('zmniejszenie obciążenia dużej powierzchni, 6.3.1.2(10): α_A = 5/7 · ψ₀ + 10/A, najwyżej 1, a w kategoriach C i D najmniej 0,6', () => {
  porownajPomiary(() => ({ strop: [alfaA('A-stropy', 20), alfaA('A-stropy', 100), alfaA('C3', 1000)] }), PARAMETRY_EN1991_1_1.duzaPowierzchnia.polska);
});

const STROPY = ['A-stropy', 'A-schody', 'A-balkony', 'B', 'C1', 'C2', 'C3', 'C4', 'C5', 'D1', 'D2'] as const;

it.each([
  ['stropy, tablica 6.2', () => ({ strop: STROPY.map((u) => OPIS_UZYTKOWANIA[u].q) }), PARAMETRY_EN1991_1_1.stropy.polska],
  ['najmniejsza wartość na stropach według NB.1', () => ({ strop: STROPY.map((u) => OPIS_UZYTKOWANIA[u].zalacznikPL ?? 0) }), PARAMETRY_EN1991_1_1.stropyNajmniej.polska],
  ['magazyny, tablica 6.4', () => ({ strop: OPIS_UZYTKOWANIA.E1.q }), PARAMETRY_EN1991_1_1.magazyny.polska],
  ['garaże, tablica 6.8', () => ({ strop: [OPIS_UZYTKOWANIA.F.q, OPIS_UZYTKOWANIA.G.q] }), PARAMETRY_EN1991_1_1.garaze.polska],
  ['dachy, tablica 6.10', () => ({ strop: OPIS_UZYTKOWANIA.H.q }), PARAMETRY_EN1991_1_1.dachy.polska],
] as const)('program podpowiada obciążenie użytkowe z normy: %s', (_, pomiar, polska) => {
  porownajPomiary(pomiar, polska);
});
