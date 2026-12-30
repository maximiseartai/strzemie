/** Tabela sił ze schowka. Układy kolumn są takie, jak kopiują je programy, a liczby z belki 6 m pod 10 kN/m: M = 45 kNm, V = 30 kN. */
import { describe, expect, it } from 'vitest';
import { czytajTabele, ulozNaBelce } from '../src/index.ts';

const M = (x: number) => 30 * x - 5 * x ** 2;
const V = (x: number) => 30 - 10 * x;
const osie = [0, 1.5, 3, 4.5, 6];

it('tabulator i przecinek, z jednostkami w nagłówku', () => {
  const t = czytajTabele(['x [m]\tMy [kNm]\tVz [kN]\tN [kN]', ...osie.map((x) => [x, M(x), V(x), 0].map((v) => v.toFixed(2).replace('.', ',')).join('\t'))].join('\n'))!;
  expect(t.niezrozumiane).toEqual([]);
  expect(t.kolumny).toEqual(['x', 'M', 'V', 'N']);
  expect(t.wiersze.map((w) => w.M)).toEqual(osie.map((x) => Number(M(x).toFixed(2))));
  expect(t.dokladnosc).toBeCloseTo(0.005, 9);
});

it('średnik i kropka, niutony i centymetry, druga linia nagłówka z jednostkami', () => {
  const t = czytajTabele(['Position;Bending moment;Shear force', 'cm;Nm;N', ...osie.map((x) => `${x * 100};${M(x) * 1000};${V(x) * 1000}`)].join('\r\n'))!;
  expect(t.wiersze.map((w) => [w.x, w.M, w.V])).toEqual(osie.map((x) => [expect.closeTo(x, 9), expect.closeTo(M(x), 9), expect.closeTo(V(x), 9)]));
});

it('bez nagłówka przyjmuje kolejność x, M, V i mówi o tym', () => {
  const t = czytajTabele(osie.map((x) => `${x.toFixed(2)}   ${M(x).toFixed(1)}   ${V(x).toFixed(1)}`).join('\n'))!;
  expect(t.bezNaglowka).toBe(true);
  expect(t.wiersze[2]).toMatchObject({ x: 3, M: 45, V: 0 });
});

describe('tabela z Robota, w której pręt, punkt i przypadek stoją w jednej kolumnie', () => {
  const wiersze = [1, 2].flatMap((pret) => osie.flatMap((x) => ['4 (K)', '5 (K)'].map((c, i) => `${pret}/ ${x.toFixed(2).replace('.', ',')}/ ${c}\t0,0\t${String(V(x)).replace('.', ',')}\t${String(M(x) * (i + 1)).replace('.', ',')}`)));
  const t = czytajTabele(['Pręt/Punkt (m)/Przypadek\tFX (kN)\tFZ (kN)\tMY (kNm)', ...wiersze].join('\n'))!;

  it('rozdziela je i trzyma nazwy z pliku', () => {
    expect(t.niezrozumiane).toEqual([]);
    expect(t.wiersze).toHaveLength(20);
    expect(t.wiersze[5]).toMatchObject({ pret: '1', przypadek: '5 (K)', x: 3, M: 90 });
  });

  it('pręty liczone od zera stają jeden za drugim, a przypadki tworzą obwiednię', () => {
    const s = ulozNaBelce(t, false, null);
    expect(s.dlugosc).toBe(12);
    const i = s.x.indexOf(9);
    expect([s.Mmin[i], s.Mmax[i]]).toEqual([45, 90]);
    expect(ulozNaBelce(t, true, '4 (K)').Mmax[i]).toBe(-45);
  });
});

it('liczby z odstępem co trzy cyfry i z długim minusem', () => {
  const t = czytajTabele('x\tM\n0\t\u22121\u00a0234,5\n1\t2 000')!;
  expect(t.wiersze.map((w) => w.M)).toEqual([-1234.5, 2000]);
});

it('mówi, którego wiersza nie rozumie i dlaczego', () => {
  const t = czytajTabele('Węzeł\tM\n1\t10\n2\tabc')!;
  expect(t.niezrozumiane.map((n) => [n.linia, n.powod])).toEqual([
    [2, 'Tu jest numer węzła, a nie położenie. Skopiuj tabelę z punktami wzdłuż pręta.'], [3, '„abc” to nie jest liczba.'],
  ]);
  expect(czytajTabele('Dzień dobry')).toBeNull();
});
