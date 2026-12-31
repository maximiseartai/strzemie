import { describe, expect, it } from 'vitest';
import { kolejka, zadanieZTekstu, zapiszZadanie } from '../src/index.ts';
import { NAZWY_TEMATOW, temat, warianty, zgodne } from './pomoc.ts';

describe.each(NAZWY_TEMATOW)('temat %s', (nazwa) => {
  const z = temat(nazwa);
  const lista = warianty(z, 240);

  it('daje 240 różnych belek', () => {
    expect(lista).toHaveLength(240);
    expect(new Set(lista.map((w) => JSON.stringify(w.dane))).size).toBe(240);
    expect(lista.map((w) => w.numer)).toEqual(Array.from({ length: 240 }, (_, i) => i + 1));
  });

  it('drugi przebieg jest identyczny, a następny rocznik to jego dalszy ciąg', () => {
    const k = kolejka(z);
    k.doNumeru(120);
    expect(JSON.stringify(k.warianty)).toBe(JSON.stringify(lista.slice(0, 120)));
    k.doNumeru(240);
    expect(JSON.stringify(k.warianty)).toBe(JSON.stringify(lista));
  });

  it('nie zależy od kolejności pól w pliku', () => {
    const odwrotnie = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).reverse()) as T;
    const inny = zadanieZTekstu(zapiszZadanie(odwrotnie({ ...z, parametry: odwrotnie(z.parametry), dane: odwrotnie(z.dane) })));
    expect(inny.ok && warianty(inny.zadanie, 40).map((w) => w.dane)).toEqual(lista.slice(0, 40).map((w) => w.dane));
  });

  it('pytania i typowe błędy nie zmieniają numerów', () => {
    expect(warianty({ ...z, pytania: [], typoweBledy: [] }, 40)).toEqual(lista.slice(0, 40));
  });

  // Zmiana silnika, która przesunie kolejkę, zmieniłaby dane ludziom, którzy mają już kartki. Ten test ma o tym powiedzieć.
  it('numery znaczą to samo co w dniu rozdania', () => {
    expect([1, 7, 120, 240].map((n) => lista[n - 1]!.parametry)).toMatchSnapshot();
  });
});

describe('klucz zgadza się z rachunkiem na kartce', () => {
  it('belka przegubowa: reakcje z trzech równań, momenty z reakcji', () => {
    for (const { parametry, wyniki } of warianty(temat('gerbera'), 60)) {
      const { L1, L2, a, c, q, P } = parametry as Record<string, number> as Record<'L1' | 'L2' | 'a' | 'c' | 'q' | 'P', number>;
      // Prawa część leży na przegubie i na podporze C, więc każda bierze połowę jej obciążenia.
      const V = (q * (L2 - a)) / 2;
      const B = (P * c + (q * (L1 + a) ** 2) / 2 + V * (L1 + a)) / L1;
      const A = P + q * (L1 + a) + V - B;
      zgodne(wyniki.R_C, V);
      zgodne(wyniki.R_B, B);
      zgodne(wyniki.R_A, A);
      zgodne(wyniki.M_min, -((q * a * a) / 2 + V * a));
      const x = A - q * c > P ? (A - P) / q : A > q * c ? c : A / q;
      const M = A * x - (q * x * x) / 2 - (x > c ? P * (x - c) : 0);
      zgodne(wyniki.M_max, Math.max(M, (q * (L2 - a) ** 2) / 8));
    }
  });

  it('żebro dwuprzęsłowe: moment nad podporą z obwiedni 6.10a i 6.10b, potem μ, ξ i A_s1', () => {
    const fcd = { 'C25/30': 25 / 1.4, 'C30/37': 30 / 1.4 };
    for (const { parametry, wyniki } of warianty(temat('zebro'), 60)) {
      const { L, s, g, p, h, beton } = parametry as Record<'L' | 's' | 'g' | 'p' | 'h', number> & { beton: keyof typeof fcd };
      const G = g * s + 0.25 * (h / 1000) * 25;
      const q = Math.max(1.35 * G + 1.5 * 0.7 * p * s, 0.85 * 1.35 * G + 1.5 * p * s);
      // Belka leży na podporze szerokiej na 250 mm, więc szczyt momentu maleje o F·t/8, a F = 1,25qL, 5.3.2.2(4).
      const M = (q * L * L) / 8 - (1.25 * q * L * 0.25) / 8;
      zgodne(wyniki.M_Ed_podpora, M);
      zgodne(wyniki.V_Ed, (5 * q * L) / 8);
      const mi = (wyniki.M_Ed_podpora! * 1e6) / (fcd[beton] * 250 * wyniki.d_podpora! ** 2);
      const ksi = 1 - Math.sqrt(1 - 2 * mi);
      zgodne(wyniki.ksi_podpora, ksi);
      zgodne(wyniki.A_s1_podpora, (wyniki.M_Ed_podpora! * 1e6) / ((1 - ksi / 2) * wyniki.d_podpora! * (500 / 1.15)) / 100);
    }
  });
});
