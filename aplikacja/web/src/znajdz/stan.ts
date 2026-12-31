/** To, co ktoś wpisał albo narzucił. Puste pole bierze wartość z bieżącej belki, więc po jej zmianie pytanie zaczyna się od niej. */
import { create } from 'zustand';
import type { IdOddzialywania } from '@strzemie/silnik';
import type { Ceny } from '@strzemie/uproszczony';
import { useProjekt } from '../stan/projekt.ts';
import { NAJSZERSZA, NAJWYZSZA } from '@strzemie/edycja/znajdz/siatka';

/** Przykładowe ceny robót, nie z cennika. Te same, którymi mierzono przegląd w `eksperyment/wersja-2`. */
export const CENY: Ceny = { beton: { 20: 415, 25: 430, 30: 450, 35: 475, 40: 500, 45: 525, 50: 550 }, stal: 6, deskowanie: 90 };

export type Kryterium = 'koszt' | 'stal' | 'wysokosc';

interface Wpisane {
  L: number | null;
  g: number | null;
  q: number | null;
  kategoria: IdOddzialywania | null;
  otulina: number | null;
}
const Z_BELKI: Wpisane = { L: null, g: null, q: null, kategoria: null, otulina: null };

/** Przekrój wskazany na wykresie albo na liście. Zostaje wybrany także wtedy, gdy zmieni się rozpiętość, a razem z nią pręty. */
export type Wskazany = `${number}x${number}x${number}`;

export interface Ograniczenia {
  /** Najwyższa i najszersza dopuszczona belka, mm. Największa z przeglądu = bez ograniczenia. */
  h: number;
  b: number;
  /** f_ck jedynego dopuszczonego betonu. null = dowolny. */
  beton: number | null;
}
export const BEZ_OGRANICZEN: Ograniczenia = { h: NAJWYZSZA, b: NAJSZERSZA, beton: null };

interface StanSzukania extends Wpisane {
  ograniczenia: Ograniczenia;
  kryterium: Kryterium;
  ceny: Ceny;
  wskazany: Wskazany | null;
}

export const useZnajdz = create<StanSzukania>(() => ({ ...Z_BELKI, ograniczenia: BEZ_OGRANICZEN, kryterium: 'koszt', ceny: CENY, wskazany: null }));

export const ogranicz = (o: Partial<Ograniczenia>): void => useZnajdz.setState((s) => ({ ograniczenia: { ...s.ograniczenia, ...o } }));

useProjekt.subscribe((teraz, przed) => {
  if (teraz.projekt !== przed.projekt) useZnajdz.setState({ ...Z_BELKI, wskazany: null });
});
