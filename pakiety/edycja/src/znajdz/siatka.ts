/** Belki, które przeglądamy: każdy beton z każdą szerokością i wysokością, a w każdym przekroju wszystkie pręty i strzemiona. */
import { przeszukaj, type Porcja, type WariantBelki, type Zadanie } from '@strzemie/uproszczony';

const co50 = (od: number, dokad: number): number[] => Array.from({ length: (dokad - od) / 50 + 1 }, (_, i) => od + 50 * i);

/** f_ck, MPa. Algorytm zna beton do C50/60. */
export const BETONY = [20, 25, 30, 35, 40, 45, 50] as const;

export const SZEROKOSCI = co50(200, 500);

/** Od 1000 mm norma każe dodać pręty na bokach, a tych przegląd nie zna. */
export const WYSOKOSCI = co50(250, 950);

export const NAJSZERSZA = SZEROKOSCI.at(-1)!;

export const NAJWYZSZA = WYSOKOSCI.at(-1)!;

/** Jeden przekrój z jednego betonu, z najlepszym zbrojeniem, jakie w nim wystarcza. */
export interface Przekroj {
  fck: number;
  b: number;
  h: number;
  /** Wszystkie warianty zbrojenia, także te, które odpadły od razu, bo pręty się nie mieszczą albo jest ich za mało. */
  przejrzane: number;
  policzone: number;
  dobre: number;
  /** null = w tym przekroju nie wystarcza żadne zbrojenie. */
  najtansza: WariantBelki | null;
  najmniejStali: WariantBelki | null;
}

export const ilePrzekrojow = (z: Zadanie): number => z.betony.length * z.szerokosci.length * z.wysokosci.length;

export function przejrzyj(z: Zadanie, { od, do: dokad }: Porcja): Przekroj[] {
  const [nB, nH] = [z.szerokosci.length, z.wysokosci.length];

  return Array.from({ length: dokad - od }, (_, i) => {
    const nr = od + i;
    const { przejrzane, policzone, dobre, najtansze, najlzejsze } = przeszukaj(z, { od: nr, do: nr + 1 });

    return {
      fck: z.betony[Math.floor(nr / (nB * nH))]!, b: z.szerokosci[Math.floor(nr / nH) % nB]!, h: z.wysokosci[nr % nH]!,
      przejrzane, policzone, dobre, najtansza: najtansze[0] ?? null, najmniejStali: najlzejsze[0] ?? null,
    };
  });
}
