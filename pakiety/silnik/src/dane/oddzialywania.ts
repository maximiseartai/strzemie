/**
 * Oddziaływania i ich współczynniki wg PN-EN 1990 z załącznikiem krajowym PL.
 * Kombinacje biorą gamma z `projekt.parametry`, bo użytkownik może je zmienić. Tu są wartości normowe.
 */
import { NORMY, type IdNormy } from '../normy.ts';
import type { IdOddzialywania, Parametry } from '../schemat.ts';

export const ID_CIEZARU_WLASNEGO = 'ciezar-wlasny';

export const ID_OSIADANIA = 'osiadanie';

export const KOMBINACYJNE = ['kombinacja', 'gammaGsup', 'gammaGinf', 'gammaQ', 'ksi', 'szachownica'] as const satisfies readonly (keyof Parametry)[];

export type ParametryKombinacji = Pick<Parametry, (typeof KOMBINACYJNE)[number]>;

export const KOMBINACJA_PL: ParametryKombinacji = { kombinacja: '6.10ab', gammaGsup: 1.35, gammaGinf: 1, gammaQ: 1.5, ksi: 0.85, szachownica: true };

export interface Psi {
  /** Wartość kombinacyjna. */
  psi0: number;
  /** Wartość częsta. */
  psi1: number;
  /** Wartość quasi-stała. */
  psi2: number;
}

interface Wspolne {
  nazwa: string;
  gamma: { niekorzystne: number; korzystne: number };
}

/** Obciążenia jednej grupy zmiennej są razem wiodące albo razem towarzyszące. */
export type GrupaZmienna = 'uzytkowe' | 'suwnica' | 'snieg' | 'wiatr' | 'temperatura';

export type Oddzialywanie =
  | (Wspolne & { grupa: GrupaZmienna; psi: Psi })
  | (Wspolne & { grupa: 'stale' | 'wyjatkowe'; psi: null });

export const NA_DACHU_OSOBNO = { uzytkowe: 'H', klimat: ['snieg', 'wiatr'], norma: 'EC1-1-1:2004', punkt: '3.3.2(1)' } as const satisfies {
  readonly uzytkowe: IdOddzialywania; readonly klimat: readonly GrupaZmienna[]; readonly norma: IdNormy; readonly punkt: string;
};

export const ZDANIE_O_DACHU = `Użytkowe dachu nie działa razem ze śniegiem ani z wiatrem na dachu, ${NORMY[NA_DACHU_OSOBNO.norma].znak}, ${NA_DACHU_OSOBNO.punkt}.`;

const Q = { niekorzystne: KOMBINACJA_PL.gammaQ, korzystne: 0 };

const zmienne = (grupa: GrupaZmienna, nazwa: string, psi0: number, psi1: number, psi2: number): Oddzialywanie =>
  ({ nazwa, grupa, gamma: Q, psi: { psi0, psi1, psi2 } });

/**
 * psi: tablica A1.1. Wszystkie kategorie użytkowe tworzą jedną grupę, bo wg PN-EN 1991-1-1 3.3.1(2)
 * razem są jednym oddziaływaniem, gdy działają ze śniegiem lub wiatrem.
 */
export const TABELA_ODDZIALYWAN: Record<IdOddzialywania, Oddzialywanie> = {
  G: { nazwa: 'Stałe', grupa: 'stale', gamma: { niekorzystne: KOMBINACJA_PL.gammaGsup, korzystne: KOMBINACJA_PL.gammaGinf }, psi: null },
  A: zmienne('uzytkowe', 'Użytkowe A: mieszkania', 0.7, 0.5, 0.3),
  B: zmienne('uzytkowe', 'Użytkowe B: biura', 0.7, 0.5, 0.3),
  C: zmienne('uzytkowe', 'Użytkowe C: miejsca zebrań', 0.7, 0.7, 0.6),
  D: zmienne('uzytkowe', 'Użytkowe D: handel', 0.7, 0.7, 0.6),
  E: zmienne('uzytkowe', 'Użytkowe E: magazyny', 1, 0.9, 0.8),
  F: zmienne('uzytkowe', 'Użytkowe F: pojazdy do 30 kN', 0.7, 0.7, 0.6),
  Gp: zmienne('uzytkowe', 'Użytkowe G: pojazdy od 30 do 160 kN', 0.7, 0.5, 0.3),
  H: zmienne('uzytkowe', 'Użytkowe H: dachy', 0, 0, 0),
  // psi2 zależy od udziału ciężaru stałego suwnicy (PN-EN 1991-3, tablica A.2), 0,3 to wartość typowa.
  suwnica: zmienne('suwnica', 'Suwnica', 1, 0.9, 0.3),
  snieg: zmienne('snieg', 'Śnieg, do 1000 m n.p.m.', 0.5, 0.2, 0),
  sniegGory: zmienne('snieg', 'Śnieg, powyżej 1000 m n.p.m.', 0.7, 0.5, 0.2),
  wiatr: zmienne('wiatr', 'Wiatr', 0.6, 0.2, 0),
  temperatura: zmienne('temperatura', 'Temperatura', 0.6, 0.5, 0),
  wyjatkowe: { nazwa: 'Wyjątkowe', grupa: 'wyjatkowe', gamma: { niekorzystne: 1, korzystne: 0 }, psi: null },
};
