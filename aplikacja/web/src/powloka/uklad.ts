import { TELEFON } from '../stan/widok.ts';
import { useZapytanie } from '../ui/kursor.tsx';
import { REM } from '../ui/rem.ts';

export type Uklad = 'szeroki' | 'sredni' | 'telefon';

/** Te same progi stoją w zapytaniach `@media` tego katalogu. */
export function useUklad(): Uklad {
  const szeroki = useZapytanie('(min-width: 68.75em)');
  const telefon = useZapytanie(TELEFON);
  return szeroki ? 'szeroki' : telefon ? 'telefon' : 'sredni';
}

/** Panel obok bryły albo pod nią, px. Kamera odsuwa od niego belkę, więc wymiar musi znać także scena. */
export const PANEL = { szerokosc: 22.5 * REM, wysokosc: 20 * REM } as const;
