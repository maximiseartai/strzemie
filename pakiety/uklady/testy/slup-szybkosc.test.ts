/** Czas słupa przy przeciąganiu: samo zbrojenie i cała rama. Limity mierzy `npm run szybkosc`. */
import { expect } from 'vitest';
import { limitCzasu, mierz } from '../../silnik/testy/szybkosc.ts';
import { policzSlup } from '@strzemie/silnik';
import { dobierzZbrojenieSlupa, drugiRzad, policzSlupUkladu, policzUklad, slupZSilami, wyboczenie, zbudujGotowy, type SlupUkladu, type Uklad } from '../src/index.ts';

const najkrocej = (ile: number, f: () => unknown): number => Math.min(...Array.from({ length: ile }, () => { const t = performance.now(); f(); return performance.now() - t; }));
const wpisany = slupZSilami({ wysokosc: 3.5, przekroj: { ksztalt: 'prostokat', b: 350, h: 350 }, l0: 3, sily: [{ nazwa: 'A', N: 1400, M: [90, -40], Mbok: [10, 5] }, { nazwa: 'B', N: 700, M: [120, 60] }, { nazwa: 'C', N: 500, M: [-60, 20] }] });
const slup = policzSlupUkladu(wpisany, 'slup') as SlupUkladu;
const goly = zbudujGotowy('ramaWielopietrowa', { przesla: 3, pietra: 4 });
const { wyboczenie: _, udzialDlugotrwaly: __, zestawy: ___, ...e } = slup.element;
const rama: Uklad = { ...goly, elementy: [{ ...e, id: 'S', prety: ['Słup B1'] }] };

mierz('słup z trzema zestawami sił po zmianie zbrojenia w 1 ms', () => {
  expect(najkrocej(200, () => policzSlup(slup.dane))).toBeLessThan(limitCzasu(1));
});
mierz('słup w ramie z 28 prętów razem z ramą w 25 ms', () => {
  expect(najkrocej(20, () => policzSlupUkladu(rama, 'S'))).toBeLessThan(limitCzasu(25));
});
mierz('siła krytyczna i drugi rząd tej ramy w 25 ms', () => {
  const wynik = policzUklad(goly);
  if (!wynik.ok) throw new Error();
  expect(najkrocej(20, () => [wyboczenie(wynik), drugiRzad(wynik)])).toBeLessThan(limitCzasu(25));
});
mierz('dobór prętów w 150 ms', () => {
  expect(najkrocej(5, () => dobierzZbrojenieSlupa(slup))).toBeLessThan(limitCzasu(150));
});
