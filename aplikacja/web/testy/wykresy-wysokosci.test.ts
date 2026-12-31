import { describe, expect, it } from 'vitest';
import { rozdzielWysokosc, WYS_OSI } from '../src/wykresy/wysokosci.ts';

const suma = (miejsce: number, wielkosci: readonly ('M' | 'V' | 'T' | 'ugiecie')[]) => {
  const w = rozdzielWysokosc(miejsce, wielkosci);
  const [tytulZOdstepem, podOsia] = [52, 16];

  return wielkosci.reduce((s, k) => s + w[k] + tytulZOdstepem, WYS_OSI + podOsia);
};

describe('wysokość wykresów', () => {
  it.each([[660, ['M', 'V', 'ugiecie']], [660, ['M', 'V', 'T', 'ugiecie']], [560, ['M', 'V', 'ugiecie']]] as const)('w oknie %i px mieszczą się bez przewijania i bez pustego dołu', (miejsce, wielkosci) => {
    expect(suma(miejsce, wielkosci)).toBeLessThanOrEqual(miejsce);
    expect(suma(miejsce, wielkosci)).toBeGreaterThan(miejsce - 8);
  });

  it('w niskim oknie zostają czytelne, a w wysokim nie rosną bez końca', () => {
    expect(rozdzielWysokosc(200, ['M', 'V', 'ugiecie'])).toMatchObject({ M: 104, V: 80, ugiecie: 68 });
    expect(rozdzielWysokosc(3000, ['M', 'V', 'ugiecie']).M).toBe(256);
  });
});
