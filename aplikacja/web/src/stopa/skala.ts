/** Skala płaskiego rysunku. Stoi, dopóki coś jest w ręku, więc krawędź jedzie dokładnie za kursorem, a dopasowuje się po puszczeniu. */
import { useLayoutEffect, useRef } from 'react';
import { useStopa } from './stan.ts';

export interface SkalaRysunku {
  /** Pikseli na metr. */
  s: number;
  /** Gdzie na rysunku jest punkt (0, 0), px. */
  x0: number;
  y0: number;
}

export function useStojaca(nowa: SkalaRysunku, rozmiar: string): SkalaRysunku {
  const wReku = useStopa((s) => s.ciagnie !== null);
  const poprzednia = useRef<{ skala: SkalaRysunku; rozmiar: string } | null>(null);
  const p = poprzednia.current;
  const skala = wReku && p?.rozmiar === rozmiar ? p.skala : nowa;
  useLayoutEffect(() => { poprzednia.current = { skala, rozmiar }; });
  return skala;
}
export const n = (v: number): number => Math.round(v * 10) / 10;
export type Px = readonly [number, number];
export const sciezka = (p: readonly Px[], zamknij = true): string => (p.length === 0 ? '' : `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}${zamknij ? 'Z' : ''}`);
