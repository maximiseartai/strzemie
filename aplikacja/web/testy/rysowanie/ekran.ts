import type { Tresc } from '@strzemie/dokumenty';
import type { PrzekrojZKlockow } from '@strzemie/silnik';
import type { ComponentType } from 'react';
import type { MiejsceNaPrecie } from '../../src/przemieszczenia/Przesuwka.tsx';
import type { WidokBelki } from '../../src/stan/widok.ts';

export type Px = readonly [number, number];

export type Trzyma = 'nic' | 'tlo' | 'rzecz' | 'pret' | 'maluje' | 'stawia' | 'kopia' | 'obraz';

export interface NaRysunku {
  readonly narzedzie: string;
  readonly pioro: boolean;
  readonly domkniety: boolean;
  readonly wybrane: string;
  readonly krok: boolean;
  readonly pole: string;
  readonly prety: boolean;
  readonly usunieta: boolean;
  readonly kopia: boolean;
  readonly powielone: boolean;
}

export interface Ile {
  readonly podpory: number;
  readonly przeguby: number;
  readonly obciazenia: readonly { readonly id: string; readonly rodzaj: string; readonly wartosc: number }[];
}

export interface Ekran {
  readonly Rysunek: ComponentType;
  readonly slucha: string;
  readonly szerokoscPx: 0 | 1200;
  readonly useKlawisze: () => void;
  readonly wZakladce: WidokBelki;
  readonly innaZakladka: string;
  readonly tensamRysunek: string;
  readonly nowy: (nazwa: string) => Tresc;
  readonly poOtwarciu: (pierwszy: boolean) => void;
  readonly widac: () => NaRysunku;
  readonly ile: () => Ile;
  readonly wybierz: (narzedzie: string) => void;
  readonly coChwyci: (cel: string) => Trzyma;
  readonly wcisnij: (trzyma: Trzyma, cel: string) => void;
  readonly rusz: (trzyma: Trzyma) => void;
  readonly pusc: () => void;
  readonly otworzPole: () => void;
  readonly wpisz: () => void;
  readonly enter: () => void;
  readonly escWPolu: () => void;
  readonly coSieRusza?: () => Tresc | PrzekrojZKlockow | MiejsceNaPrecie;
}

export const BEZ_NARZEDZI = { narzedzie: 'brak', pioro: false, domkniety: false, wybrane: 'nic', prety: true, usunieta: false, kopia: false, powielone: false } as const;

export const NIC_NIE_STANELO: Ile = { podpory: 0, przeguby: 0, obciazenia: [] };

export function nieMa(): never {
  throw new Error('Tego na tym ekranie nie da się zrobić.');
}

export const BEZ_POLA = { szerokoscPx: 0, otworzPole: nieMa, wpisz: nieMa, enter: nieMa, escWPolu: nieMa, wybierz: nieMa, ile: () => NIC_NIE_STANELO, coChwyci: () => 'rzecz' } satisfies Partial<Ekran>;

export const poKolei = <T,>(lista: readonly T[]): (() => T) => {
  let i = 0;

  return () => {
    const nastepny = lista[i++ % lista.length];

    if (nastepny === undefined) throw new Error('Pusta lista.');

    return nastepny;
  };
};
