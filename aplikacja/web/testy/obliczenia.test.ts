import { describe, expect, it } from 'vitest';
import { relacja, zapiszPare, zapiszWynik } from '../src/obliczenia/zapis.ts';

describe('zapis liczb w obliczeniach', () => {
  it('daje wartości i granicy tę samą dokładność, zależną od wielkości', () => {
    expect(zapiszPare(0.2034, 0.3, 'mm')).toEqual({ wartosc: '0,20', granica: '0,30\u202fmm' });
    expect(zapiszPare(10.21, 24, 'mm')).toEqual({ wartosc: '10,2', granica: '24,0\u202fmm' });
    expect(zapiszPare(150, 342.75, 'mm')).toEqual({ wartosc: '150', granica: '343\u202fmm' });
    expect(zapiszPare(1234.56, 223.84, 'kNm')).toEqual({ wartosc: '1\u202f234,6', granica: '223,8\u202fkNm' });
    expect(zapiszPare(0.00931, 0.00134, '')).toEqual({ wartosc: '0,00931', granica: '0,00134' });
  });
  it('pokazuje cztery cyfry znaczące wyniku i nie wypisuje NaN', () => {
    expect(zapiszWynik(457, 'mm')).toBe('457\u202fmm');
    expect(zapiszWynik(0.735_12, '')).toBe('0,7351');
    expect(zapiszWynik(-12.3456, 'kN')).toBe('\u221212,35\u202fkN');
    expect(zapiszWynik(Number.NaN, 'mm')).toBe('–');
    expect(zapiszPare(Number.POSITIVE_INFINITY, Number.NaN, 'mm')).toEqual({ wartosc: '–', granica: '–' });
  });
  it('zapisuje znak, który naprawdę zachodzi', () => {
    expect([relacja(1, 2, 'max'), relacja(3, 2, 'max'), relacja(3, 2, 'min'), relacja(1, 2, 'min')]).toEqual(['≤', '>', '≥', '<']);
  });
});
