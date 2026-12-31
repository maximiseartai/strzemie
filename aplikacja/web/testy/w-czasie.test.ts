/** Ugięcie w czasie na ekranie: te same liczby co w silniku i oś, na której widać pierwszy rok. */
import { describe, expect, it } from 'vitest';
import { analizuj, CZASY, PRZYKLADY, projektStartowy, ugiecieWCzasie } from '@strzemie/silnik';
import { miejsceNaOsi, najblizszaChwila, PODZIALKI_CZASU, poCzasie, zdanieChwili } from '../src/obliczenia/w-czasie.ts';

const zwykly = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ');

describe('oś czasu', () => {
  it('jest logarytmiczna: zero i 50 lat na końcach, a rok dalej niż w połowie', () => {
    expect([0, 50 * 365].map(miejsceNaOsi)).toEqual([0, 1]);
    // ln 366 / ln 18251 = 5,903 / 9,812.
    expect(miejsceNaOsi(365)).toBeCloseTo(0.6016, 3);
  });
  it('suwak staje tylko w chwilach policzonych przez silnik, a każda podziałka jest jedną z nich', () => {
    CZASY.forEach((dni, i) => {
      expect(najblizszaChwila(CZASY, miejsceNaOsi(dni))).toBe(i);
      expect(najblizszaChwila(CZASY, Math.round(1000 * miejsceNaOsi(dni)) / 1000)).toBe(i);
    });
    for (const { dni } of PODZIALKI_CZASU) expect(CZASY).toContain(dni);
  });
  it('każda chwila ma nazwę', () => {
    expect(CZASY.map(poCzasie)).toEqual([
      'Zaraz po obciążeniu', 'Po 3 dniach', 'Po tygodniu', 'Po 2 tygodniach', 'Po miesiącu', 'Po 3 miesiącach', 'Po pół roku', 'Po roku', 'Po 2 latach', 'Po 5 latach', 'Po 10 latach', 'Po 50 latach',
    ]);
  });
});

it.each([['start', projektStartowy()] as const, ...PRZYKLADY.map((p) => [p.id, p.projekt] as const)])('%s: zdanie ma liczby silnika, a na końcu tę, którą sprawdza warunek', (_, projekt) => {
  const w = analizuj(projekt);
  if (!w.ok) throw new Error('statyka');
  const { czasy, czesci } = ugiecieWCzasie(w)!;
  const mm = (v: number) => v.toFixed(Math.abs(v) < 10 ? 1 : 0).replace('.', ',').replace(/^-(0,0)$/, '$1').replace('-', '\u2212');
  for (const c of czesci) {
    czasy.forEach((dni, i) => expect(zwykly(zdanieChwili(czasy, c, i))).toBe(dni === 0
      ? `Zaraz po obciążeniu: ${mm(c.w[i]!)} mm, zwykle mniej` : `${poCzasie(dni)}: ${mm(c.w[i]!)} mm, zwykle od ${mm(c.od[i]!)} do ${mm(c.do[i]!)} mm`));
    // Po 50 latach pełzanie i skurcz są już prawie skończone.
    const s = w.analiza.sprawdzenia.find((q) => q.id === `sgu-ugiecie-${c.numer}`)!;
    expect(Math.abs(c.w.at(-1)! - s.wartosc)).toBeLessThan(0.02 * s.wartosc + 0.05);
  }
});
