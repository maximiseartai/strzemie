import { expect } from 'vitest';

import type { KlasaBetonu, WartoscKrajowa } from '../src/index.ts';

export type Pomiar = () => Readonly<Record<string, WartoscKrajowa>>;

export interface OslabienieOdKlasy {
  readonly przed: number;
  readonly dzielnik: number;
}

export const zDwochKlas = (wartosc: (beton: KlasaBetonu, fck: number) => number): OslabienieOdKlasy => {
  const [slabszy, mocniejszy] = [wartosc('C20/25', 20), wartosc('C50/60', 50)];

  const nachylenie = (slabszy - mocniejszy) / 30;

  const przed = slabszy + 20 * nachylenie;

  return { przed, dzielnik: przed / nachylenie };
};

export function porownajPomiary(pomiar: Pomiar, polska: WartoscKrajowa): void {
  const miejsca = Object.entries(pomiar());

  expect(miejsca.length, 'pomiar ma podać co najmniej jedno miejsce').toBeGreaterThan(0);

  for (const [miejsce, wynik] of miejsca) {
    const [liczby, wzorzec] = [[wynik].flat(), [polska].flat()];

    expect(liczby.length, miejsce).toBe(wzorzec.length);

    liczby.forEach((liczba, i) => {
      const oczekiwana = Number(wzorzec[i]);

      expect((Number(liczba) - oczekiwana) / (oczekiwana || 1), `${miejsce}: jest ${liczba}, a w tabeli ${oczekiwana}`).toBeCloseTo(0, 5);
    });
  }
}
