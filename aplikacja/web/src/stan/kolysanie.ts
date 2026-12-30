/** Spokojny, powtarzalny ruch belki, która nie stoi. Jedno tempo i jeden przycisk dla schematu i bryły. */
import { create } from 'zustand';
import { mniejRuchu } from './zniszczenie.ts';

/** Ruch, który sam się nie kończy, musi dać się zatrzymać. Kto prosi system o mniej ruchu, od razu widzi belkę wychyloną. */
export const useKolysanie = create<{ gra: boolean }>(() => ({ gra: typeof window === 'undefined' || !mniejRuchu() }));

/** Jeden okres: w dół, chwila postoju, powrót, chwila postoju, ms. */
export const KOLYSANIE_MS = 3200;

const plynnie = (u: number): number => u * u * (3 - 2 * u);

/** Część pełnego wychylenia, 0 do 1, w chwili `t` od początku okresu, ms. */
export function wychylenie(t: number): number {
  const u = (((t % KOLYSANIE_MS) + KOLYSANIE_MS) % KOLYSANIE_MS) / KOLYSANIE_MS;
  if (u < 0.45) return plynnie(u / 0.45);
  if (u < 0.6) return 1;
  return u < 0.95 ? plynnie((0.95 - u) / 0.35) : 0;
}
