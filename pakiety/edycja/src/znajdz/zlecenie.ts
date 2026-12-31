/** Składa pytanie dla przeglądu z tego, co wpisano, i z bieżącej belki. */
import { TABELA_ODDZIALYWAN, type IdOddzialywania, type Projekt } from '@strzemie/silnik';
import type { Ceny } from '@strzemie/uproszczony';
import type { Zlecenie } from './projekt.ts';
import { BETONY, SZEROKOSCI, WYSOKOSCI } from './siatka.ts';
import type { ZBelki } from './z-belki.ts';

/** Wartości, które widać w polach. */
export interface Szukane {
  /** m */
  L: number;
  g: number;
  q: number;
  kategoria: IdOddzialywania;
  otulina: number;
}

/** Puste pole znaczy „jak w bieżącej belce”. */
export const szukane = (wpisane: { [K in keyof Szukane]: Szukane[K] | null }, z: ZBelki): Szukane => ({
  L: wpisane.L ?? z.L, g: wpisane.g ?? z.g, q: wpisane.q ?? z.q, kategoria: wpisane.kategoria ?? z.kategoria, otulina: wpisane.otulina ?? z.otulina,
});

export function zloz(s: Szukane, z: ZBelki, projekt: Projekt, ceny: Ceny): Zlecenie {
  const { psi0, psi2 } = TABELA_ODDZIALYWAN[s.kategoria].psi!;
  const { parametry, belka, obciazenia, nazwa, srodowisko } = projekt;
  const jakWBelce = s.L === z.L && s.g === z.g && s.q === z.q && s.kategoria === z.kategoria;

  return {
    zadanie: {
      L: Math.round(s.L * 1000), g: s.g, q: s.q, psi0, psi2, betony: betonyDla(z), otulina: s.otulina, szerokosci: SZEROKOSCI, wysokosci: WYSOKOSCI,
      podpora: z.podpora, wMax: parametry.wMax, ugiecie: parametry.ugiecieGraniczne, ceny,
    },
    kategoria: s.kategoria, nazwa, srodowisko, zostaje: z.zostaje && jakWBelce ? { belka, obciazenia } : null,
  };
}

/** Słabszego betonu norma w tym środowisku nie dopuszcza, więc silnik odrzuciłby każdą taką belkę. */
export const betonyDla = ({ najslabszyBeton }: ZBelki): readonly number[] => BETONY.filter((fck) => fck >= najslabszyBeton);
