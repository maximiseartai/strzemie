import { create } from './magazyn.ts';
import type { Kierunek } from './kroki.ts';

export interface HistoriaZadania {
  readonly krok: (kierunek: Kierunek) => boolean;
  readonly mozna: (kierunek: Kierunek) => boolean;
  readonly widacDokument: () => boolean;
  readonly naZmiane: (f: () => void) => () => void;
}

const BEZ_ZADANIA: HistoriaZadania = { krok: () => false, mozna: () => false, widacDokument: () => false, naZmiane: () => () => undefined };

export const useHistoriaZadania = create<HistoriaZadania>(() => BEZ_ZADANIA);
