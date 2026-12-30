/** Siły w dowolnym miejscu belki, a nie w najbliższej stacji. */
import type { Model, Sekcja } from '../model.ts';
import type { PolaStanu, Tablica } from '../wyniki.ts';

export interface Miejsce {
  x: number;
  /** Najbliższa stacja. O rysie mówi ona, bo rysa ma własną szerokość strefy. */
  stacja: number;
  sekcja: Sekcja;
  /** kNm i kN, znaki jak w całym silniku. */
  M: number;
  V: number;
  T: number;
  N: number;
  bok: { M: number; V: number } | null;
}

/** Bliżej niż tyle metrów to ta sama stacja. Miejsce z ekranu ma pełne centymetry, a stacje są zaokrąglone do mikrometra. */
const TA_SAMA = 1e-6;

/** Najbliższa stacja. W miejscu skoku ta z lewej. */
export function stacjaPrzy(stacje: Tablica, x: number): number {
  let i = 0;
  for (let k = 1; k < stacje.length; k++) if (Math.abs(stacje[k]! - x) < Math.abs(stacje[i]! - x)) i = k;
  return i;
}

/**
 * Skoki i końce prętów mają własne stacje, więc między sąsiednimi obciążenie jest gładkie: V, T i N zmieniają się liniowo, a M parabolą, której
 * nachyleniem jest V. Stały dodatek do nachylenia daje obciążenie wzdłuż belki przyłożone poza jej osią.
 */
export function silyWMiejscu(model: Model, { sily }: Pick<PolaStanu, 'sily'>, x: number): Miejsce {
  const { x: stacje } = model;
  const stacja = stacjaPrzy(stacje, x);
  const sekcja = (k: number) => model.sekcje[model.sekcjaStacji[k]!]!;
  if (Math.abs(stacje[stacja]! - x) < TA_SAMA || x < stacje[0]! || x > stacje.at(-1)!) {
    return {
      x: stacje[stacja]!, stacja, sekcja: sekcja(stacja), M: sily.M[stacja]!, V: sily.V[stacja]!, T: sily.T[stacja]!, N: sily.N?.[stacja] ?? 0,
      bok: sily.bok ? { M: sily.bok.M[stacja]!, V: sily.bok.V[stacja]! } : null,
    };
  }
  const po = stacje.findIndex((v) => v > x);
  const przed = po - 1;
  const h = stacje[po]! - stacje[przed]!;
  const t = (x - stacje[przed]!) / h;
  const liniowo = (w: Tablica) => w[przed]! + (w[po]! - w[przed]!) * t;
  // Odchyłka od prostej między końcami: połowa zmiany nachylenia razy t·(1 - t).
  const moment = (M: Tablica, V: Tablica) => liniowo(M) - ((V[po]! - V[przed]!) * h * t * (1 - t)) / 2;
  return {
    x, stacja, sekcja: [przed, po].map(sekcja).find((s) => s.odX <= x && x <= s.doX) ?? sekcja(stacja),
    M: moment(sily.M, sily.V), V: liniowo(sily.V), T: liniowo(sily.T), N: sily.N ? liniowo(sily.N) : 0,
    bok: sily.bok ? { M: moment(sily.bok.M, sily.bok.V), V: liniowo(sily.bok.V) } : null,
  };
}
