import { skladKombinacji, type KombinacjaRamy, type RamaWKombinacjach, type Uklad } from '@strzemie/uklady';
import { opisKombinacji } from '@strzemie/edycja/schematy';

export interface SpisKombinacji {
  readonly symbol: (k: KombinacjaRamy) => string;
  readonly wpisy: readonly { readonly symbol: string; readonly opis: string }[];
}

const KAZDY_PRET = Infinity;

export const kombinacjaSlowami = (u: Uklad, r: Pick<RamaWKombinacjach, 'opis' | 'rama'>, k: KombinacjaRamy): string => opisKombinacji(u, skladKombinacji(r, k), k.strona, KAZDY_PRET);

export function spisKombinacji(u: Uklad, r: RamaWKombinacjach, uzyte: readonly KombinacjaRamy[]): SpisKombinacji {
  const symbole = new Map<string, string>();

  for (const k of uzyte) {
    const opis = kombinacjaSlowami(u, r, k);

    if (!symbole.has(opis)) symbole.set(opis, `K${symbole.size + 1}`);
  }

  return { symbol: (k) => symbole.get(kombinacjaSlowami(u, r, k)) ?? '', wpisy: [...symbole].map(([opis, symbol]) => ({ symbol, opis })) };
}
