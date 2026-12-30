import { useZapytanie } from '../ui/kursor.tsx';

export type Uklad = 'szeroki' | 'sredni' | 'telefon';

/** Progi z research/04 7.3. Te same liczby stoją w zapytaniach `@media` tego katalogu. */
export function useUklad(): Uklad {
  const szeroki = useZapytanie('(min-width: 1280px)');
  const telefon = useZapytanie('(max-width: 767px)');
  return szeroki ? 'szeroki' : telefon ? 'telefon' : 'sredni';
}
