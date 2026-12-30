/** Kilka wartości wpisanych jednym ciągiem. Oczekiwane wartości wynikają z zapisu na rysunku, nie z kodu. */
import { describe, expect, it } from 'vitest';
import { czytajPrety, czytajStrzemiona, czytajWymiary } from '../src/dane/zapis-razem.ts';

const GRANICE = { b: [100, 3000], h: [100, 3000] } as const;

describe('zapis razem', () => {
  it.each([
    ['25x45', { b: 250, h: 450 }], ['250x450', { b: 250, h: 450 }], ['25 X 45', { b: 250, h: 450 }], ['25*45', { b: 250, h: 450 }],
    ['30x120', { b: 300, h: 1200 }], ['24,5x50', { b: 245, h: 500 }], ['24.5x50', { b: 245, h: 500 }],
  ])('wymiary „%s” w centymetrach albo milimetrach', (tekst, wynik) => {
    expect(czytajWymiary(tekst, GRANICE)).toEqual({ ok: true, wartosc: wynik });
  });

  it.each(['3fi16', '3 fi 16', '3FI16', '3f16', '3#16', '3⌀16', '3x16'])('pręty „%s”', (tekst) => {
    expect(czytajPrety(tekst)).toEqual({ ok: true, wartosc: { liczba: 3, srednica: 16 } });
  });

  it.each(['6co200', 'fi6co200', 'fi 6 co 20', '6/200', '⌀6 co 20', '6c20'])('strzemiona „%s”', (tekst) => {
    expect(czytajStrzemiona(tekst)).toEqual({ ok: true, wartosc: { srednica: 6, rozstaw: 200 } });
  });

  it.each([
    ['literówka w wymiarze', czytajWymiary('25x4', GRANICE), /40 mm.*od 100/],
    ['niedokończone wymiary', czytajWymiary('25x', GRANICE), /25x45/],
    ['średnica, której nie ma w handlu', czytajPrety('3fi15'), /⌀15/],
    ['za dużo prętów', czytajPrety('30fi16'), /od 1 do 20/],
    ['niedokończone strzemiona', czytajStrzemiona('fi6'), /6co200/],
  ])('%s to błąd, a nie inna belka', (_, wynik, tresc) => {
    expect(wynik).toEqual({ ok: false, blad: expect.stringMatching(tresc) });
  });
});
