import type { StanKombinacji } from '@strzemie/silnik';
import { najgorszaKombinacja, wKombinacji, type RamaWKombinacjach } from './rama.ts';
import { RUCHY, type Ruch } from './schemat.ts';
import type { Stan } from './statyka/rozwiaz.ts';

export interface Zakres {
  min: number;
  max: number;
}

export function zakresWWezle(r: RamaWKombinacjach, stan: StanKombinacji, wezel: string, co: Ruch, czego: (s: Stan) => Float64Array): Zakres {
  const i = 6 * r.rama.model.numerWezla.get(wezel)! + RUCHY.indexOf(co);
  const f = (s: Stan): number => czego(s)[i]!;
  const skrajny = (znak: 1 | -1): number => wKombinacji(r, najgorszaKombinacja(r, stan, (s) => znak * f(s)), f) + 0;

  return { min: skrajny(-1), max: skrajny(1) };
}

export const zakresReakcji = (r: RamaWKombinacjach, stan: StanKombinacji, wezel: string, co: Ruch): Zakres => zakresWWezle(r, stan, wezel, co, (s) => s.reakcje);
