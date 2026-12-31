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

const naRozdzialNaprezen = (alfa: number): readonly [number, number] => (alfa > 0.5 ? [396 / (13 * alfa - 1), 456 / (13 * alfa - 1)] : [36 / alfa, 41.5 / alfa]);

const naStosunekNaprezen = (psi: number): number => (psi > -1 ? 42 / (0.67 + 0.33 * psi) : 62 * (1 - psi) * Math.sqrt(-psi));

export interface KlasaZSila extends KlasaPrzekroju {
  alfa: number;
  psi: number;
}

export interface UkladNaprezen {
  sciskajacaN: number;
  zginaWPionie: boolean;
  zginaWBok: boolean;
}

const NIC_NIE_SCISKA = [Infinity, Infinity, Infinity] as const;

export const SAMO_SCISKANIE = { zginaWPionie: false, zginaWBok: false } as const;

export function klasaPrzySile({ A, h, b, tw, tf, r }: PrzekrojDwuteowy, fy: number, { sciskajacaN, zginaWPionie, zginaWBok }: UkladNaprezen): KlasaZSila {
  const epsilon = Math.sqrt(235 / fy);
  const wysokosc = h - 2 * tf - 2 * r;
  const srodnikRozciagany = sciskajacaN <= 0 && !zginaWPionie;
  const alfa = zginaWPionie ? Math.min(1, Math.max(0, 0.5 * (1 + sciskajacaN / (wysokosc * tw * fy)))) : 1;
  const psi = zginaWPionie ? Math.min(1, (2 * sciskajacaN) / (A * fy) - 1) : 1;
  const srodnik = scianka(wysokosc, tw, srodnikRozciagany ? NIC_NIE_SCISKA : [...naRozdzialNaprezen(alfa), naStosunekNaprezen(psi)], epsilon);
  const pas = scianka((b - tw - 2 * r) / 2, tf, srodnikRozciagany && !zginaWBok ? NIC_NIE_SCISKA : PAS_WSPORNIKOWY_SCISKANY, epsilon);

  return { epsilon, pas, srodnik, alfa, psi, klasa: pas.klasa > srodnik.klasa ? pas.klasa : srodnik.klasa };
}
