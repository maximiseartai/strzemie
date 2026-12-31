import { describe, expect, it } from 'vitest';
import { policzStope } from '../src/stopa/index.ts';
import { sily, stopa, zestaw } from './stopa-pomoc.ts';

const Z_CWICZEN = [
  { rodzaj: 'lawa', L: 1, B: 1.8, D: 1, G: [176.24, 0, 0.539], Q: [67.5, 0, 5.775], fi: 33, c: 0, q: 19.8, gamma: 16.22, Rd: 1224 },
  { rodzaj: 'lawa', L: 1, B: 2.033, D: 1.7, G: [189.092, 0, 0.539], Q: [67.5, 0, 5.775], fi: 14, c: 15, q: 26.94, gamma: 15.64, Rd: 385 },
  { rodzaj: 'stopa', L: 4.3, B: 3.7, D: 1.7, G: [1420.439, 110, 367], Q: [471.84, 130, 371.72], fi: 14, c: 15, q: 26.727, gamma: 12.86, Rd: 2661.607 },
  { rodzaj: 'lawa', L: 1, B: 2.5, D: 0.9, G: [273.87, 0, 4.568], Q: [156.75, 0, 11.419], fi: 33, c: 0, q: 9.6, gamma: 10.89, Rd: 1180.02 },
  { rodzaj: 'lawa', L: 1, B: 2.9, D: 2.1, G: [309.37, 0, 4.568], Q: [156.75, 0, 11.419], fi: 14.5, c: 25, q: 16.8, gamma: 10.79, Rd: 711.17 },
  { rodzaj: 'lawa', L: 1, B: 1.6, D: 0.9, G: [133.8, 0, 0], Q: [60, 0, -5.52], fi: 30.5, c: 0, q: 17.85, gamma: 10.71, Rd: 581.4 },
  { rodzaj: 'lawa', L: 1, B: 1.9, D: 1.8, G: [152.0, 0, 0], Q: [60, 0, -5.52], fi: 13.1, c: 12.4, q: 28.51, gamma: 9.11, Rd: 296.2 },
  { rodzaj: 'stopa', L: 3.4, B: 2.5, D: 1.5, G: [947.3, 120, 310], Q: [458, 95, 266.8], fi: 30.5, c: 0, q: 22.66, gamma: 9.52, Rd: 2940.2 },
  { rodzaj: 'stopa', L: 5.6, B: 4.9, D: 1.8, G: [1622.9, 120, 346], Q: [565.3, 95, 542.1], fi: 13.1, c: 6.2, q: 28.4, gamma: 9.11, Rd: 3057.5 },
] as const;

const H_STOPY = 0.4;

describe('opór podłoża z ćwiczeń z fundamentowania', () => {
  it.each(Z_CWICZEN)('$rodzaj $L x $B, D = $D', ({ rodzaj, L, B, D, G, Q, fi, c, q, gamma, Rd }) => {
    const naSpod = ([V, H, M]: readonly [number, number, number]) => sily(V, rodzaj === 'lawa' ? { MB: M } : { HL: H, ML: M - H * H_STOPY });

    const wynik = policzStope(stopa({
      rodzaj, L, B, h: H_STOPY, glebokosc: D, slup: { ksztalt: 'prostokat', L: rodzaj === 'lawa' ? 1000 : 300, B: 300 },
      grunt: { rodzaj: 'parametry', ciezar: q / D, ciezarPod: gamma, fi, c }, zestawy: [zestaw(naSpod(G), naSpod(Q))], inne: { ciezar: 1e-9 },
    }));

    expect(Math.abs(wynik.grunt.zOdplywem!.Rd / Rd - 1)).toBeLessThan(0.01);
  });

  it('zadanie z siłą poziomą: ciężary, z odpływem i bez', () => {
    const wynik = policzStope(stopa({
      L: 2, B: 2, h: 0.5, slup: { ksztalt: 'prostokat', L: 500, B: 500 }, glebokosc: 1, zasypka: 22, poziomSil: 1,
      grunt: { rodzaj: 'parametry', ciezar: 22, fi: 19, c: 33, cu: 150, woda: 4 }, zestawy: [zestaw(sily(1200), sily(150, { HB: 110, MB: 120 }))],
    }));

    expect(wynik.kombinacje[0]!.charakterystyczne.calkowite.V).toBeCloseTo(1444.375, 2);
    expect(wynik.grunt.zOdplywem!.Rd).toBeCloseTo(1748.8, 0);
    expect(wynik.grunt.bezOdplywu!.Rd).toBeCloseTo(2091.8, 0);
  });
});

const plytka = (glebokosc: number) => policzStope(stopa({
  L: 2, B: 2, h: 0.5, slup: { ksztalt: 'prostokat', L: 350, B: 350 }, glebokosc, zasypka: 17.5,
  grunt: { rodzaj: 'parametry', ciezar: 17.5, fi: 34, c: 0 }, zestawy: [zestaw(sily(300), sily(100))],
}));

describe('program mówi, czego nie sprawdził', () => {
  it('słabsza warstwa pod stopą', () => {
    expect(plytka(1.4).uwagi.map((u) => u.tresc).join(' ')).toMatch(/warstw/i);
  });

  it('stopa płycej niż najmniejsza polska strefa przemarzania, 0,8 m', () => {
    expect(plytka(0.6).uwagi.map((u) => u.pole)).toContain('stopa.glebokosc');
  });
});
