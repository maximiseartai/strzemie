import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { Odpowiedz, Pytanie, Zmiana } from '../src/pytanie.ts';
import type { LiczbaZMiejscem, Slad } from '../src/slad.ts';
import { Zadana, Zdanie, type BezCyfr } from '../src/zdanie.ts';

type DaSieUtworzyc = abstract new (...args: never[]) => object;

type Czesci<C extends readonly (string | Zadana)[]> = Parameters<typeof Zdanie.z<C>>;

describe('odpowiedzi nie da się wpisać ręką', () => {
  it('liczba w odpowiedzi to tylko Liczba ze śladu, a podobny obiekt nią nie jest', () => {
    const podrobiona = { wartosc: 5, jednostka: 'kN', tekst: '5 kN', nazwa: 'Siła', opis: '', krok: {}, miejsce: {}, zrodlo: '', zMiejscami: String };

    expectTypeOf(podrobiona).not.toExtend<LiczbaZMiejscem>();
    expectTypeOf<typeof LiczbaZMiejscem>().not.toExtend<DaSieUtworzyc>();
    expectTypeOf<typeof Slad>().not.toExtend<DaSieUtworzyc>();
    expectTypeOf<Extract<Odpowiedz, { rodzaj: 'liczba' }>['wlasciwa']>().toEqualTypeOf<LiczbaZMiejscem>();
    expectTypeOf<Pytanie['krok']>().toEqualTypeOf<LiczbaZMiejscem>();
    expectTypeOf<Pytanie['tresc']>().toEqualTypeOf<Zdanie>();
  });

  it('pytanie „co się stanie, gdy” nie powstanie bez zdania, dlaczego tak się stanie', () => {
    expectTypeOf<Zmiana['powod']>().toEqualTypeOf<Zdanie>();
    expectTypeOf<Omit<Zmiana, 'powod'>>().not.toExtend<Zmiana>();
  });

  it('tekst pytania nie przyjmie cyfry ani tekstu złożonego w biegu', () => {
    expectTypeOf<BezCyfr<'co 100 mm'>>().toBeNever();
    expectTypeOf<BezCyfr<string>>().toBeNever();
    expectTypeOf<BezCyfr<'co drugi pręt'>>().toEqualTypeOf<'co drugi pręt'>();
    expectTypeOf<Czesci<['co 100 mm']>>().toEqualTypeOf<[never]>();
    expectTypeOf<Czesci<[string]>>().toEqualTypeOf<[never]>();
    expectTypeOf<typeof Zdanie>().not.toExtend<DaSieUtworzyc>();
  });

  it('liczba z pytania „co, gdy” jest tą samą, która wchodzi do przeliczenia', () => {
    const u = zbudujZaczatek('rama');
    const uzyte: number[] = [];

    const { nowa } = Zadana.liczba(100, 'mm', (v) => {
      uzyte.push(v);

      return u;
    });

    expectTypeOf<typeof Zadana>().not.toExtend<DaSieUtworzyc>();
    expect(Zdanie.z('Strzemiona co ', nowa, '?').tekst).toBe('Strzemiona co 100\u202fmm?');
    expect(uzyte).toEqual([100]);
  });
});
