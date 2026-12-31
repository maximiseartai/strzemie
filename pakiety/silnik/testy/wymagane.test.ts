import { describe, expect, expectTypeOf, it } from 'vitest';

import { ostatni, pierwszy, wymagane } from '../src/wymagane.ts';

type Przyjmuje<T> = Parameters<typeof wymagane<T>>[0];

describe('wymagane', () => {
  it('oddaje wartość, także zero i pusty napis, a brak nazywa po imieniu', () => {
    expect(wymagane([0][0], 'liczba')).toBe(0);
    expect(wymagane([''][0], 'napis')).toBe('');
    expect(() => wymagane([1][3], 'czwarta liczba')).toThrow('Brakuje: czwarta liczba.');
    expect(() => pierwszy([], 'pręt')).toThrow('Brakuje: pręt.');
    expect(ostatni([1, 2], 'pręt')).toBe(2);
  });

  it('nie przyjmuje wartości, w której null i undefined mogą znaczyć co innego', () => {
    expectTypeOf<number>().toExtend<Przyjmuje<number | undefined>>();
    expectTypeOf<undefined>().toExtend<Przyjmuje<number | undefined>>();
    expectTypeOf<null>().toExtend<Przyjmuje<number | null>>();
    expectTypeOf<null>().not.toExtend<Przyjmuje<number | null | undefined>>();
    expectTypeOf<undefined>().not.toExtend<Przyjmuje<number | null | undefined>>();
  });
});
