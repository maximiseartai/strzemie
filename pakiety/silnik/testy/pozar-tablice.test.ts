/** Tablice 5.5 do 5.7 i ich reguły. Wartości oczekiwane z normy (research/dane/pozar.json) albo policzone ręcznie. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { temperaturaKrytyczna } from '../src/pozar/materialy.ts';
import { KLASY_TABLIC, odczytajTablice, odlegloscOsi, PRZY_PODPORZE, SRODNIK_WA, type BelkaWTablicy } from '../src/pozar/tablice.ts';

interface Tablice {
  t5_5: { wiersze: Record<string, [number, number][]> };
  t5_6: { wiersze: Record<string, [number, number][]> };
  t5_7: { wiersze: Record<string, number> };
  srodnik: { wiersze: Record<string, { WA: number }> };
}
const { tablice: norma } = JSON.parse(readFileSync(new URL('./dane/pozar.json', import.meta.url), 'utf8')) as { tablice: Tablice };

/** Prostokąt, w którym każdy pręt leży `a` od spodu i od boku. */
const belka = (b: number, a: number, zmiany: Partial<BelkaWTablicy> = {}): BelkaWTablicy =>
  ({ uklad: 'swobodna', strony: 'trzy', b, bw: b, h: 2 * b, Ac: 2 * b * b, dEff: null, fck: 30, wapienne: false, a, aMin: a, aBok: a + 10, jednaWarstwa: true, ...zmiany });
const klasa = (b: number, a: number, zmiany: Partial<BelkaWTablicy> = {}) => odczytajTablice(belka(b, a, zmiany)).klasa;

describe('wartości z normy', () => {
  it.each([['5.5', norma.t5_5], ['5.6', norma.t5_6]] as const)('tablica %s: wszystkie pary', (tablica, { wiersze }) => {
    for (const R of KLASY_TABLIC) {
      for (const [b, a] of wiersze[`R${R}`]!) {
        expect.soft(odlegloscOsi(tablica, R, b), `R${R} b=${b}`).toBe(a);
        const uklad = tablica === '5.5' ? 'swobodna' : 'ciagla';
        expect.soft(klasa(b, a, { uklad }), `R${R} ${b}/${a}`).toBeGreaterThanOrEqual(R);
        expect.soft(klasa(b, a - 1, { uklad }), `R${R} ${b}/${a - 1}`).toBeLessThan(R);
      }
      const [najwezsza, a] = wiersze[`R${R}`]![0]!;
      expect.soft(klasa(najwezsza - 1, a), `R${R} za wąska`).toBeLessThan(R);
    }
  });

  it('grubości środnika WA, 5.6.1(1), i tablica 5.7', () => {
    for (const R of KLASY_TABLIC) expect(SRODNIK_WA[R]).toBe(norma.srodnik.wiersze[`R${R}`]!.WA);
    expect(PRZY_PODPORZE).toEqual({ 120: norma.t5_7.wiersze['R120'], 180: norma.t5_7.wiersze['R180'], 240: norma.t5_7.wiersze['R240'] });
  });

  it('między kolumnami liniowo: b = 250 przy R 120', () => {
    expect(odlegloscOsi('5.6', 120, 250)).toBe(40);
    expect(odlegloscOsi('5.5', 120, 220)).toBe(62.5);
  });
});

describe('reguły', () => {
  it('pręt narożny potrzebuje 10 mm więcej od boku, ale tylko w jednej warstwie i do szerokości z kolumny 4, 5.6.1(8)', () => {
    expect(klasa(300, 40, { aBok: 49 })).toBe(60);
    expect(klasa(300, 40, { aBok: 50 })).toBe(90);
    expect(klasa(300, 40, { aBok: 40, jednaWarstwa: false })).toBe(90);
    expect(klasa(400, 35, { aBok: 35 })).toBe(90);
  });

  it('pojedynczy pręt nie może leżeć zbyt płytko, choć średnia jest dobra', () => {
    expect(klasa(300, 40, { jednaWarstwa: false, aMin: 19 })).toBe(0);
    expect(klasa(300, 40, { jednaWarstwa: false, aMin: 20 })).toBe(90);
  });

  it('temperatura krytyczna: słabiej napięty pręt może leżeć płycej, mocniej napięty musi głębiej', () => {
    expect([1, 0.8, 0.6, 0.35, 0.1].map(temperaturaKrytyczna)).toEqual([350, 425, 500, 600, 700]);
    // Przy 0,35: Δa = 0,1·(500 - 600) = -10 mm, więc R 90 dla b = 300 wymaga 30 zamiast 40.
    expect(klasa(300, 30, { wykorzystanie: 0.35 })).toBe(90);
    expect(klasa(300, 29, { wykorzystanie: 0.35 })).toBe(60);
    // Przy 0,8: +7,5 mm.
    expect(klasa(300, 47.5, { wykorzystanie: 0.8 })).toBe(90);
    expect(klasa(300, 47, { wykorzystanie: 0.8 })).toBe(60);
    // Belce ciągłej norma tej ulgi nie daje.
    expect(klasa(250, 24, { uklad: 'ciagla', wykorzystanie: 0.35 })).toBe(60);
  });

  it('bardzo mocno napięte pręty wymagają też szerszej belki, 5.2(10)', () => {
    // σ/f_yk = 1: θ_cr = 350, b_min = 200 + 0,8·50 = 240 dla R 120, a = 60 + 15.
    expect(klasa(240, 75, { wykorzystanie: 1 })).toBe(120);
    expect(klasa(239, 90, { wykorzystanie: 1 })).toBe(90);
  });

  it('dwuteowa z szeroką dolną półką: przykład policzony ręcznie z (5.10)', () => {
    const polka = { bw: 120, Ac: 1e6 };
    // Już R 60 wymaga d_eff ≥ b_min = 120, więc półka o wysokości 100 mm jest za cienka, choćby pręty leżały bardzo głęboko.
    expect(klasa(300, 200, { ...polka, dEff: 100 })).toBe(30);
    // R 60, b = 180, d_eff = 120: b > 1,4·120 i 180·120 = 21 600 < 2·120² = 28 800, więc a = 32,5·(1,85 - √(120/180)).
    const w = odczytajTablice(belka(180, 40, { ...polka, dEff: 120 })).wiersze.find((q) => q.klasa === 60)!;
    expect(w.a).toBeCloseTo(32.5 * (1.85 - Math.sqrt(120 / 180)), 6);
  });

  it('cztery strony w ogniu: wysokość i pole przekroju, 5.6.4', () => {
    // R 120: b_min = 200, więc pole co najmniej 80 000 mm².
    expect(klasa(200, 65, { strony: 'cztery', h: 400, Ac: 80_000 })).toBe(120);
    expect(klasa(200, 65, { strony: 'cztery', h: 390, Ac: 78_000 })).toBe(90);
  });

  it('belka ciągła bez długich górnych prętów liczy się od R 90 jak swobodnie podparta', () => {
    const uklad = { uklad: 'ciagla' } as const;
    expect(klasa(250, 26, uklad)).toBe(90);
    expect(klasa(250, 26, { ...uklad, goraWystarcza: false })).toBe(60);
  });

  it('duże ścinanie przy podporze pośredniej wymaga szerokości z tablicy 5.7', () => {
    const d = { uklad: 'ciagla', duzeScinanie: true } as const;
    expect(klasa(219, 45, d)).toBe(90);
    expect(klasa(220, 45, d)).toBe(120);
  });

  it('beton C60 wymaga głębszych prętów, a C90 tablice nie obejmują', () => {
    // k = 1,1: R 60 dla b = 300 to 27,5 mm.
    expect(klasa(300, 27.5, { fck: 60 })).toBe(60);
    expect(klasa(300, 27, { fck: 60 })).toBe(30);
    expect(klasa(700, 200, { fck: 90 })).toBe(0);
  });
});
