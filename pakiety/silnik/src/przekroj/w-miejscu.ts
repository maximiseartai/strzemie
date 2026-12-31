/** Siły w dowolnym miejscu belki, a nie w najbliższej stacji. */
import { element, wymagane } from '../krotki.ts';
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
  let najblizej = Infinity;

  for (const [k, stacja] of stacje.entries()) {
    const odleglosc = Math.abs(stacja - x);

    if (odleglosc < najblizej) [i, najblizej] = [k, odleglosc];
  }

  return i;
}

export const sekcjaWStacji = (model: Pick<Model, 'sekcje' | 'sekcjaStacji'>, stacja: number): Sekcja => wymagane(model.sekcje[element(model.sekcjaStacji, stacja)], `sekcja prętów w stacji ${stacja}`);

/**
 * Skoki i końce prętów mają własne stacje, więc między sąsiednimi obciążenie jest gładkie: V, T i N zmieniają się liniowo, a M parabolą, której
 * nachyleniem jest V. Stały dodatek do nachylenia daje obciążenie wzdłuż belki przyłożone poza jej osią.
 */
export function silyWMiejscu(model: Model, { sily }: Pick<PolaStanu, 'sily'>, x: number): Miejsce {
  const { x: stacje } = model;
  const stacja = stacjaPrzy(stacje, x);
  const sekcja = (k: number) => sekcjaWStacji(model, k);

  if (Math.abs(element(stacje, stacja) - x) < TA_SAMA || x < element(stacje, 0) || x > element(stacje, stacje.length - 1)) {
    return {
      x: element(stacje, stacja), stacja, sekcja: sekcja(stacja), M: element(sily.M, stacja), V: element(sily.V, stacja), T: element(sily.T, stacja), N: sily.N?.[stacja] ?? 0,
      bok: sily.bok ? { M: element(sily.bok.M, stacja), V: element(sily.bok.V, stacja) } : null,
    };
  }
  const po = stacje.findIndex((v) => v > x);
  const przed = po - 1;
  const h = element(stacje, po) - element(stacje, przed);
  const t = (x - element(stacje, przed)) / h;
  const liniowo = (w: Tablica) => element(w, przed) + (element(w, po) - element(w, przed)) * t;
  // Odchyłka od prostej między końcami: połowa zmiany nachylenia razy t·(1 - t).
  const moment = (M: Tablica, V: Tablica) => liniowo(M) - ((element(V, po) - element(V, przed)) * h * t * (1 - t)) / 2;

  return {
    x, stacja, sekcja: [przed, po].map(sekcja).find((s) => s.odX <= x && x <= s.doX) ?? sekcja(stacja),
    M: moment(sily.M, sily.V), V: liniowo(sily.V), T: liniowo(sily.T), N: sily.N ? liniowo(sily.N) : 0,
    bok: sily.bok ? { M: moment(sily.bok.M, sily.bok.V), V: liniowo(sily.bok.V) } : null,
  };
}
