import type { ReactNode } from 'react';
import type { Sprawdzenie } from '@strzemie/silnik';
import type { Rachunek } from './tresc.ts';

export type WierszListy = readonly [nazwa: string, tresc: ReactNode];

export interface PozycjaKartki {
  readonly id: string;
  readonly nr: number;
  readonly nazwa: string;
  readonly zdanie: string;
  readonly zle: boolean;
  readonly dopisek: string;
  readonly rachunek: Rachunek;
  readonly sprawdzenia: readonly Sprawdzenie[];
  readonly odpornosc: number | undefined;
  readonly wymiary: string;
  readonly geometria: readonly WierszListy[];
  readonly obciazenia: ReactNode;
  readonly silyPrzedWykresami: readonly ReactNode[];
  readonly silyPoWykresach: readonly ReactNode[];
  readonly szerokoscPlytyM: number | undefined;
  readonly silySaWTabeli: boolean;
}

export const tytulPozycji = ({ nr, nazwa }: Pick<PozycjaKartki, 'nr' | 'nazwa'>): string => `Poz. ${nr}. ${nazwa}`;
