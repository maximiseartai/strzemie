import { describe, expect, it } from 'vitest';
import { bezZapasu, relacja, rozbijTekst, zapiszPare, zapiszTekst, zapiszWynik } from '../src/obliczenia/zapis.ts';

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

describe('zdania silnika', () => {
  it('nie powtarza obok wykorzystania słowa „zapas”, które w odpowiedzi znaczy co innego', () => {
    expect(bezZapasu('Pręty dolne przenoszą moment w x = 2,59 m. Zapas 27%.')).toBe('Pręty dolne przenoszą moment w x = 2,59 m.');
    expect(bezZapasu('Zwiększ przekrój.')).toBe('Zwiększ przekrój.');
  });
  it('symbole dostają indeksy, a znaki przestankowe zostają w zdaniu', () => {
    expect(rozbijTekst('Rysa przenosi rozciąganie o a_l.')).toEqual([{ tekst: 'Rysa przenosi rozciąganie o a', indeks: 'l' }, { tekst: '.' }]);
    expect(rozbijTekst('beton (I_cc) i strefa h_c,ef, dalej')).toEqual([{ tekst: 'beton (I', indeks: 'cc' }, { tekst: ') i strefa h', indeks: 'c,ef' }, { tekst: ', dalej' }]);
  });
  it('średnica ma swój znak, a liczba nie rozstaje się z jednostką', () => {
    expect(zapiszTekst('Dodaj 2 pręty fi 20, razem 6,3 cm² na 1 m.')).toBe('Dodaj 2 pręty ⌀20, razem 6,3\u202fcm² na 1\u202fm.');
    expect(zapiszTekst('potrzeba 210 mm i 3 miejsca')).toBe('potrzeba 210\u202fmm i 3 miejsca');
  });
});

describe('para wartość i granica', () => {
  it('tuż przy granicy pokazuje tyle cyfr, żeby było widać różnicę', () => {
    expect(zapiszPare(24.04, 24, 'mm')).toEqual({ wartosc: '24,04', granica: '24,00\u202fmm' });
    expect(zapiszPare(24.0004, 24, 'mm')).toEqual({ wartosc: '24,0004', granica: '24,0000\u202fmm' });
    expect(zapiszPare(28.1, 24, 'mm')).toEqual({ wartosc: '28,1', granica: '24,0\u202fmm' });
    expect(zapiszPare(24, 24, 'mm')).toEqual({ wartosc: '24,0', granica: '24,0\u202fmm' });
  });
});
