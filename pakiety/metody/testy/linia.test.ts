import { describe, expect, it } from 'vitest';
import { EI, HAK, losowe, p, policz, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK, type Obc } from '../../uklady/testy/pomoc.ts';
import { liniaUgiecia, odPrzyczyn, wedlugPrzyczyn, wPunkcie, wzorLinii, zeWzoru } from '../src/index.ts';

const sily = (u: Parameters<typeof policz>[0]) => odPrzyczyn(policz(wedlugPrzyczyn(u)), ['sily']);

describe('linia ugięcia z nawiasami Clebscha', () => {
  it('belka swobodnie podparta pod siłą w środku: Pl³/48', () => {
    const l = liniaUgiecia(sily(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], prety: [p('1', 'A', 'B')], obciazenia: [{ rodzaj: 'sila', prety: ['1'], x: 3, P: 12 }] })))!;
    expect(zeWzoru(l, 3, 2)).toBeCloseTo((12 * 6 ** 3) / 48, 6);
    expect(l.wyrazy).toEqual([{ a: 0, stopien: 1, wartosc: expect.closeTo(6, 9) }, { a: 3, stopien: 1, wartosc: expect.closeTo(-12, 9) }]);
    expect(wzorLinii(l, 0)).toBe(String.raw`6\,x - 12\,\langle x - 3 \rangle`);
    expect(wzorLinii(l, 2)).toBe(String.raw`27\,x - \frac{6}{6}\,x^{3} + \frac{12}{6}\,\langle x - 3 \rangle^{3}`);
    expect(l.warunki).toEqual([{ x: 0, co: 'ugiecie' }, { x: 6, co: 'ugiecie' }]);
  });

  it('na losowych belkach wzór daje moment i ugięcie z silnika w każdym miejscu', () => {
    for (let z = 1; z <= 60; z++) {
      const r = losowe(z * 13);
      const [a, b] = [r.miedzy(2, 6), r.miedzy(2, 6)];
      const L = a + b;
      const [x1, x2] = [r.los() * L, r.los() * L].sort((q, s) => q - s) as [number, number];
      const obciazenia: Obc[] = [
        { rodzaj: 'sila', prety: ['1', '2'], x: r.los() * L, P: r.miedzy(-30, 30) }, { rodzaj: 'moment', prety: ['1', '2'], x: r.los() * L, M: r.miedzy(-20, 20) },
        { rodzaj: 'liniowe', prety: ['1', '2'], x1, x2, q1: r.miedzy(-10, 10), q2: r.miedzy(-10, 10) },
      ];
      const u = sily(uklad({ wezly: [w('A', 0, 0, r.los() < 0.5 ? UTWIERDZENIE : PRZEGUB), w('B', a, 0, WALEK), w('C', L, 0, r.los() < 0.5 ? WALEK : undefined)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')], obciazenia }));
      const l = liniaUgiecia(u)!;
      for (let i = 1; i < 20; i++) {
        const x = (L * i) / 20;
        const [nr, t] = x < a ? [0, x] : [1, x - a];
        expect(Math.abs(zeWzoru(l, x, 2) / EI - wPunkcie(u, nr, 'w', t)), `ziarno ${z}, x = ${x}`).toBeLessThan(1e-7);
        expect(Math.abs(zeWzoru(l, x, 0) - wPunkcie(u, nr, 'M', t))).toBeLessThan(1e-4);
      }
    }
  });

  it('przegub, zmiana sztywności i rama nie mają jednego wzoru', () => {
    const wezly = [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 0), w('C', 6, 0, WALEK)];
    expect(liniaUgiecia(sily(uklad({ wezly, prety: [p('1', 'A', 'B', { koniecDo: HAK }), p('2', 'B', 'C')] })))).toBeNull();
    expect(liniaUgiecia(sily(uklad({ wezly, typy: [{}, { EI: 2 * EI }], prety: [p('1', 'A', 'B'), p('2', 'B', 'C', { przekroj: '2' })] })))).toBeNull();
    expect(liniaUgiecia(sily(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 3), w('C', 4, 3)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')] })))).toBeNull();
  });
});
