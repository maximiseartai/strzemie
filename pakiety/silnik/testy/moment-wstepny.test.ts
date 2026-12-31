import { describe, expect, it } from 'vitest';
import { momentWstepny, PARAMETRY_PL, zastepczeRownomierne, type Obciazenie } from '../src/index.ts';

const liniowe = (x1: number, x2: number, q1: number, q2 = q1): Obciazenie => ({ id: 'q', nazwa: '', dzialanie: 'G', rodzaj: 'liniowe', x1, x2, q1, q2, mimosrod: 0 });

const sila = (x: number, P: number): Obciazenie => ({ id: 'P', nazwa: '', dzialanie: 'G', rodzaj: 'sila', x, P, mimosrod: 0 });

describe('moment do wymiarów wstępnych', () => {
  it('0,8 · 1,1 · (1,35 · 24 + 1,5 · 15) · 7,2² / 8 = 313,1 kNm', () => {
    const { MEd, kroki } = momentWstepny({ g: 24, q: 15, l: 7.2 }, PARAMETRY_PL);

    expect(MEd).toBeCloseTo((0.8 * 1.1 * 54.9 * 7.2 ** 2) / 8, 9);
    expect(kroki.map((k) => [k.symbol, Math.round(k.wynik * 10) / 10])).toEqual([['q_{Ed}', 54.9], ['M_{Ed}', 313.1]]);
  });
});

describe('równomierne obciążenie o tym samym momencie', () => {
  it('równe na całej długości zostaje sobą, siła w środku to 2P/L, a trójkąt do środka 2q/3', () => {
    expect(zastepczeRownomierne([liniowe(0, 6, 12)], 6)).toBeCloseTo(12, 3);
    expect(zastepczeRownomierne([sila(3, 30)], 6)).toBeCloseTo((2 * 30) / 6, 9);
    expect(zastepczeRownomierne([liniowe(0, 3, 0, 12), liniowe(3, 6, 12, 0)], 6)).toBeCloseTo((2 * 12) / 3, 2);
    expect(zastepczeRownomierne([], 6)).toBe(0);
  });
});
