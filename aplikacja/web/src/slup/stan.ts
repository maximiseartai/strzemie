/** Na co ktoś patrzy przy słupie. Nie należy do dokumentu i nie jest zapisywane. */
import { create } from 'zustand';
import type { Uklad } from '@strzemie/uklady';
import type { PropozycjaSlupa } from '@strzemie/silnik';
import type { IdWidoku } from '../scena/kadr.ts';
import type { Kierunek } from './wynik.ts';

export interface PunktDrogi { M: number; N: number }

export type GrupaSlupa = 'warunki' | 'wysokosc' | 'ksztalt' | 'materialy' | 'zbrojenie' | 'sily';

interface StanSlupa {
  otwarte: GrupaSlupa | null;
  /** Zestaw sił na rysunkach. null = ten, który decyduje. */
  zestaw: number | null;
  /** null = kierunek, w którym jest najgorzej. */
  kierunek: Kierunek | null;
  /** Punkt krzywej pod kursorem: siła i strona. Przekrój pokazuje wtedy jego oś obojętną. */
  naKrzywej: { N: number; znak: 1 | -1 } | null;
  /** Krzywa sprzed gestu. Zostaje pod nową, więc widać, o ile urosła. */
  bylaKrzywa: readonly PunktDrogi[] | null;
  kolory: boolean;
  /** null = ktoś obrócił słup ręką. */
  widok: IdWidoku | null;
  /** Co zaproponował dobór i dla jakiego słupa. */
  dobor: { po: Uklad; propozycje: readonly PropozycjaSlupa[]; wzieta: number } | { po: Uklad; uwaga: string } | null;
}

const NA_START: StanSlupa = { otwarte: null, zestaw: null, kierunek: null, naKrzywej: null, bylaKrzywa: null, kolory: true, widok: 'start', dobor: null };
export const useStanSlupa = create<StanSlupa>(() => NA_START);
export const ustawStan = (z: Partial<StanSlupa>): void => useStanSlupa.setState(z);
/** Zestaw, z którym ktoś otwiera słup z zestawienia ramy. */
let poczatek: Partial<StanSlupa> = {};
export const zacznijOd = (z: Partial<StanSlupa>): void => { poczatek = z; };
export const odNowa = (): void => {
  useStanSlupa.setState({ ...NA_START, ...poczatek });
  poczatek = {};
};
export const otworzGrupe = (otwarte: GrupaSlupa | null): void => ustawStan({ otwarte });
