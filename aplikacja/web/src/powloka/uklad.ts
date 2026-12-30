import { TELEFON } from '../stan/widok.ts';
import { useZapytanie } from '../ui/kursor.tsx';

export type Uklad = 'szeroki' | 'sredni' | 'telefon';

/** Te same progi stoją w zapytaniach `@media` tego katalogu. */
export function useUklad(): Uklad {
  const szeroki = useZapytanie('(min-width: 1100px)');
  const telefon = useZapytanie(TELEFON);
  return szeroki ? 'szeroki' : telefon ? 'telefon' : 'sredni';
}

/** Panel obok bryły albo pod nią, px. Kamera odsuwa od niego belkę, więc wymiar musi znać także scena. */
export const PANEL = { szerokosc: 340, wysokosc: 320 } as const;
