import type { Bajty } from '../zip.ts';
import type { KawalekWzoru } from './wzory.ts';

export interface Napis {
  readonly tekst: string;
  readonly gruby?: boolean;
  readonly pochyly?: boolean;
  readonly szary?: boolean;
  readonly poziom?: 'dol' | 'gora';
}

export type Wtret = Napis | { readonly wzor: readonly KawalekWzoru[] } | { readonly nowyWiersz: true };

export interface Komorka {
  readonly tresc: readonly Wtret[];
  readonly kolumn: number;
  readonly naglowek: boolean;
}

export interface Rysunek {
  readonly rodzaj: 'rysunek';
  readonly png: Bajty;
  readonly szerokoscMm: number;
  readonly wysokoscMm: number;
  readonly opis: string;
  readonly podpis: string | null;
}

export type Blok =
  | { readonly rodzaj: 'naglowek'; readonly poziom: 1 | 2 | 3; readonly tresc: readonly Wtret[]; readonly odNowejStrony: boolean }
  | { readonly rodzaj: 'akapit'; readonly tresc: readonly Wtret[]; readonly szary: boolean }
  | { readonly rodzaj: 'lista'; readonly punkty: readonly (readonly Wtret[])[] }
  | { readonly rodzaj: 'tabela'; readonly wiersze: readonly (readonly Komorka[])[]; readonly wierszyNaglowka: number }
  | { readonly rodzaj: 'wzor'; readonly wiersze: readonly (readonly KawalekWzoru[])[] }
  | Rysunek;

export interface DokumentWorda {
  readonly tytul: string;
  readonly naglowek: string;
  readonly stopka: string;
  readonly bloki: readonly Blok[];
}
