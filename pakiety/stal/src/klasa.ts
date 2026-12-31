import type { PrzekrojDwuteowy } from './przekroj.ts';

export type Klasa = 1 | 2 | 3 | 4;

export interface KlasaScianki {
  c: number;
  t: number;
  smuklosc: number;
  granice: readonly [number, number, number];
  klasa: Klasa;
}

export interface KlasaPrzekroju {
  epsilon: number;
  pas: KlasaScianki;
  srodnik: KlasaScianki;
  klasa: Klasa;
}

const PAS_WSPORNIKOWY_SCISKANY = [9, 10, 14] as const;

const SRODNIK_ZGINANY = [72, 83, 124] as const;

const KLASY = [1, 2, 3] as const;

function scianka(c: number, t: number, wielokrotnosci: readonly [number, number, number], epsilon: number): KlasaScianki {
  const smuklosc = c / t;
  const [g1, g2, g3] = wielokrotnosci;
  const granice = [g1 * epsilon, g2 * epsilon, g3 * epsilon] as const;

  return { c, t, smuklosc, granice, klasa: KLASY.find((_, i) => smuklosc <= granice[i]!) ?? 4 };
}

export function klasaPrzyZginaniu({ h, b, tw, tf, r }: PrzekrojDwuteowy, fy: number): KlasaPrzekroju {
  const epsilon = Math.sqrt(235 / fy);
  const pas = scianka((b - tw - 2 * r) / 2, tf, PAS_WSPORNIKOWY_SCISKANY, epsilon);
  const srodnik = scianka(h - 2 * tf - 2 * r, tw, SRODNIK_ZGINANY, epsilon);

  return { epsilon, pas, srodnik, klasa: pas.klasa > srodnik.klasa ? pas.klasa : srodnik.klasa };
}
