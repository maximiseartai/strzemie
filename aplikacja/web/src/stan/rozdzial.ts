import type { Krok } from '@strzemie/silnik';

export interface CzescRozdzialu {
  readonly nazwa: string | null;
  readonly zdanie: string | null;
  readonly kroki: readonly Krok[];
}

export interface RozdzialZPozycji {
  readonly tytul: string;
  readonly czesci: readonly CzescRozdzialu[];
}
