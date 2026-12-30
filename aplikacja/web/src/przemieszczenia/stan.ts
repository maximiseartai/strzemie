/** Na co patrzy ktoś na tym ekranie i co w zadaniu zmienił. Belka z programu zostaje nietknięta: pierwsza zmiana robi jej kopię tutaj. */
import { create } from 'zustand';
import type { WiezUkladu } from '@strzemie/uklady';
import { kluczWiezi, OZNACZENIA, type Ciecie, type Kierunek, type Oznaczenia, type Przyczyna, type Punkt } from '@strzemie/metody';
import type { Projekt } from '@strzemie/silnik';
import type { IdPrzykladu, Zadanie } from './zadania.ts';

export type Zrodlo = 'moja' | IdPrzykladu;
/** Kolejne metody z zajęć dopisuje się tutaj i w `METODY`. */
export type Metoda = 'punkt' | 'sily';
export type Przyczyny = Przyczyna | 'razem';

interface StanEkranu {
  zrodlo: Zrodlo;
  /** Zmieniona kopia. null = zadanie prosto ze źródła. */
  kopia: Zadanie | null;
  /** Belka, z której powstała kopia. Zmiana belki w programie kasuje kopię. */
  zBelki: Projekt | null;
  przeszlosc: (Zadanie | null)[];
  przyszlosc: (Zadanie | null)[];
  gest: string | null;

  metoda: Metoda;
  przyczyny: Przyczyny;
  oznaczenia: Oznaczenia;
  /** Razy powiększenie dobrane do rysunku. */
  powiekszenie: number;

  /** null = miejsce, które rusza się najbardziej. */
  punkt: Punkt | null;
  kierunek: Kierunek | null;
  /** Siła jednostkowa na układzie podstawowym, czyli twierdzenie redukcyjne. */
  redukcja: boolean;
  ciecia: Ciecie[];

  zdjete: WiezUkladu[];
  X: number[];
  /** Więź do kontroli kinematycznej. null = pierwsza, która się nadaje. */
  kontrola: string | null;
  /** Która para stanów jest rozpisana w kroku ze współczynnikami: „1,2” albo „1,P”. */
  para: string;

  nauka: boolean;
  odsloniete: number;
  otwarte: string[];
}

const NA_START = { punkt: null, kierunek: null, redukcja: false, ciecia: [], zdjete: [], X: [], kontrola: null, para: '1,1', odsloniete: 0, powiekszenie: 1 } satisfies Partial<StanEkranu>;

export const usePrzemieszczenia = create<StanEkranu>(() => ({
  zrodlo: 'moja', kopia: null, zBelki: null, przeszlosc: [], przyszlosc: [], gest: null,
  metoda: 'punkt', przyczyny: 'razem', oznaczenia: { uczelnia: 'poznan', poprzeczna: OZNACZENIA.poznan.poprzeczna }, nauka: false, otwarte: ['mnozenie', 'podstawowy'],
  ...NA_START,
}));
export const ustaw = usePrzemieszczenia.setState;

export const otworzZadanie = (zrodlo: Zrodlo): void => ustaw({ zrodlo, kopia: null, zBelki: null, przeszlosc: [], przyszlosc: [], gest: null, przyczyny: 'razem', ...NA_START });
export const wybierzMetode = (metoda: Metoda): void => ustaw({ metoda, odsloniete: 0, ciecia: [] });

const LIMIT = 100;

/** Zmienia zadanie. Zmiany z tym samym `gest` cofają się razem. */
export function zmienZadanie(teraz: Zadanie, zmiana: (z: Zadanie) => Zadanie, gest: string | null = null, zBelki: Projekt | null = null): void {
  ustaw((s) => ({
    kopia: zmiana(teraz), zBelki, gest, przyszlosc: [],
    przeszlosc: gest !== null && gest === s.gest ? s.przeszlosc : [...s.przeszlosc, s.kopia].slice(-LIMIT),
  }));
}
export const zakonczZmiane = (): void => ustaw({ gest: null });

export function cofnijZadanie(): boolean {
  const { przeszlosc, przyszlosc, kopia } = usePrzemieszczenia.getState();
  if (przeszlosc.length === 0) return false;
  ustaw({ kopia: przeszlosc.at(-1)!, przeszlosc: przeszlosc.slice(0, -1), przyszlosc: [kopia, ...przyszlosc], gest: null });
  return true;
}
export function ponowZadanie(): boolean {
  const { przeszlosc, przyszlosc, kopia } = usePrzemieszczenia.getState();
  if (przyszlosc.length === 0) return false;
  ustaw({ kopia: przyszlosc[0]!, przyszlosc: przyszlosc.slice(1), przeszlosc: [...przeszlosc, kopia], gest: null });
  return true;
}

/** Klik w więź zdejmuje ją, a drugi klik wstawia z powrotem. */
export function przelaczWiez(w: WiezUkladu): void {
  ustaw((s) => {
    const i = s.zdjete.findIndex((q) => kluczWiezi(q) === kluczWiezi(w));
    return i >= 0
      ? { zdjete: s.zdjete.filter((_, k) => k !== i), X: s.X.filter((_, k) => k !== i), kontrola: null, para: '1,1' }
      : { zdjete: [...s.zdjete, w], X: [...s.X, 0], kontrola: null, para: '1,1' };
  });
}
export const wybierzPodstawowy = (zdjete: readonly WiezUkladu[]): void => ustaw({ zdjete: [...zdjete], X: zdjete.map(() => 0), kontrola: null, para: '1,1' });
