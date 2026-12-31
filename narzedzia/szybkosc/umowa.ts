export const PLIKI_POMIAROW = ['pakiety/*/testy/pomiary.ts', 'aplikacja/web/testy/pomiary.ts'];

export interface ZlecenieRundy {
  readonly plikKandydata: string;
  readonly plikDawny: string;
  readonly nazwy: readonly string[];
  readonly nr: number;
  readonly sztuczneSpowolnienie: number;
}

export interface OpisPomiaru {
  readonly nazwa: string;
  readonly granicaMs: number;
  readonly porownywalny: 'tak' | 'nowy' | 'zmieniony';
}

export interface WynikPomiaru {
  readonly nazwa: string;
  readonly spowolnienie: number;
  readonly trwaloMs: number;
  readonly najkrotszeDawnej: readonly (readonly [przypadek: string, ms: number])[];
  readonly najkrotszeKandydata: readonly (readonly [przypadek: string, ms: number])[];
}

export interface WynikRundy {
  readonly opisy: readonly OpisPomiaru[];
  readonly zniknely: readonly string[];
  readonly wyniki: readonly WynikPomiaru[];
  readonly bladDawnej: string | null;
}
