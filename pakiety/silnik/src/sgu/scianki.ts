/** Czy na belce staną ścianki i o ile wolno jej się po nich ugiąć, 7.4.1(5). */
import { DOMYSLNE } from '../domyslne.ts';
import type { Projekt } from '../schemat.ts';

export interface Scianki {
  /** Mianownik granicznego przyrostu ugięcia L/n. */
  n: number;
  /** Fałsz = projekt nic o nich nie mówi. Program liczy wtedy przyrost dla zwykłej granicy, ale tylko pyta, a nie ocenia belki. */
  podane: boolean;
}

/** null = użytkownik podał, że nic kruchego na belce ani pod nią nie stoi. */
export function sciankiNaBelce({ belka: { przyrostGraniczny }, obciazenia }: Pick<Projekt, 'belka' | 'obciazenia'>): Scianki | null {
  if (przyrostGraniczny === null) return null;
  // Kto zebrał ze stropu obciążenie od lekkich ścianek, ten powiedział, że będą na nim stały.
  const zeStropu = obciazenia.some((o) => o.rodzaj === 'liniowe' && o.zeStropu !== undefined && o.zeStropu.strop.scianki > 0);
  return { n: przyrostGraniczny ?? DOMYSLNE.przyrostGraniczny, podane: przyrostGraniczny !== undefined || zeStropu };
}
