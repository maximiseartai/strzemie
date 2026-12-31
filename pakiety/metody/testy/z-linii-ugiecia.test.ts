import { expect, it } from 'vitest';
import { odczytajWielomian, stopienWielomianu, wartoscWielomianu, type Wielomian } from '@strzemie/silnik';
import { pochodneLinii } from '../src/index.ts';

function wielomian(zapis: string): Wielomian {
  const w = odczytajWielomian(zapis);

  if (!w.ok) throw new Error(w.powod);

  return w.wielomian;
}

const w = (p: Wielomian, x: number): number => wartoscWielomianu(p, [x, 0, 0]);

it('z linii belki swobodnej qx(L³ - 2Lx² + x³)/24 wraca q, qL²/8 w środku i qL/2 na podporze', () => {
  const [q, L] = [8, 3];
  const { obciazenie, moment, poprzeczna, obrot } = pochodneLinii(wielomian('9x - 2x^3 + 0,333333333333x^4'));

  expect(stopienWielomianu(obciazenie)).toBe(0);
  expect(w(obciazenie, 1)).toBeCloseTo(q, 9);
  expect(w(moment, L / 2)).toBeCloseTo((q * L ** 2) / 8, 8);
  expect(w(moment, L)).toBeCloseTo(0, 8);
  expect(w(poprzeczna, 0)).toBeCloseTo((q * L) / 2, 9);
  expect(w(obrot, 0)).toBeCloseTo((q * L ** 3) / 24, 9);
});

it('linia trzeciego stopnia nie ma obciążenia rozłożonego, tylko stałą siłę poprzeczną', () => {
  const { obciazenie, poprzeczna } = pochodneLinii(wielomian('5x^3 - 2x'));

  expect(obciazenie).toEqual([]);
  expect(w(poprzeczna, 0)).toBe(-30);
  expect(w(poprzeczna, 7)).toBe(-30);
});
