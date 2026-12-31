import type { ReactNode } from 'react';
import type { MiejsceWymiarowania, RozpietoscPrzesla, SilyWMiejscu, SilyZTablic, Sprawdzenie, SzerokoscWMiejscu } from '@strzemie/silnik';
import type { SlupNadStopa } from '../stan/uklad.ts';
import type { Rachunek } from './tresc.ts';
import type { WstepneKartki } from './wstepne.ts';

export type WierszListy = readonly [nazwa: string, tresc: ReactNode];

export interface PolkaKartki {
  readonly przyjeta: number;
  readonly miejsca: readonly SzerokoscWMiejscu[];
}

export interface MiejsceZSilami extends MiejsceWymiarowania {
  readonly sily: SilyWMiejscu;
}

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
  readonly doZbrojenia?: readonly MiejsceZSilami[];
  readonly slupNaStopie?: SlupNadStopa | null;
  readonly wstepne?: WstepneKartki | null;
  readonly swiatlo?: readonly RozpietoscPrzesla[];
  readonly tablice?: SilyZTablic | null;
  readonly polka?: PolkaKartki | null;
}

export const tytulPozycji = ({ nr, nazwa }: Pick<PozycjaKartki, 'nr' | 'nazwa'>): string => `Poz. ${nr}. ${nazwa}`;
