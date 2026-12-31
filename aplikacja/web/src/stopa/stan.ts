/** To, na co ktoś patrzy na ekranie stopy: kombinacja, obwód przebicia, kierunek przekroju i rzecz w ręku. Nie wpływa na obliczenia i nie jest zapisywane. */
import { create } from 'zustand';
import type { KierunekStopy } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import type { IdWidoku } from '../scena/kadr.ts';
import { policzona } from './model.ts';
import { wyboryDokumentu } from '../stan/wybory.ts';

export type Pokaz = 'nacisk' | 'przebicie' | 'zginanie';
export type Uchwycone = 'sila' | 'bokL' | 'bokB' | 'wysokosc' | 'glebokosc' | 'slup' | 'obwod' | 'woda' | `warstwa-${number}`;
export type Grupa = 'warunki' | 'ksztalt' | 'grunt' | 'sily' | 'zbrojenie' | 'materialy';

interface StanStopy {
  /** Co widać na bryle. */
  pokaz: Pokaz;
  /** Numer w `wynik.kombinacje`. null = ta, w której grunt jest wykorzystany najbardziej. */
  kombinacja: number | null;
  /** Obwód przebicia, m od lica. null = najgorszy. */
  obwod: number | null;
  /** Wzdłuż którego boku idzie przekrój i zginanie. */
  kierunek: KierunekStopy;
  ciagnie: Uchwycone | null;
  /** Nacisk, który na rysunku ma pełną głębokość, kPa. Stoi, dopóki coś jest w ręku, więc widać, czy wykres rośnie. */
  skala: number;
  przechyl: boolean;
  /** Strona, z której patrzymy. null = ktoś obrócił rysunek ręką. */
  widok: IdWidoku | null;
  otwarte: Grupa | null;
  warstwa: number | null;
  wGruncie: 'nosnosc' | 'osiadanie';
  /** Skąd ktoś tu przyszedł. Żyje do zamknięcia karty. */
}

const PIERWSZY: StanStopy = { pokaz: 'nacisk', kombinacja: null, obwod: null, kierunek: 'L', ciagnie: null, skala: 300, przechyl: true, widok: 'start', otwarte: null, warstwa: null, wGruncie: 'nosnosc' };
export const useStopa = create<StanStopy>(() => PIERWSZY);

wyboryDokumentu.wraca(useStopa, ({ kombinacja, kierunek, obwod, warstwa, otwarte }) => ({ kombinacja, kierunek, obwod, warstwa, otwarte }));

export const stanStopy = useStopa.getState;
export const ustaw = (zmiana: Partial<StanStopy>): void => useStopa.setState(zmiana);
/** Otwarta stopa nie dziedziczy niczego po poprzedniej, oprócz sposobu patrzenia. */
export const odNowa = (zmiana: Partial<StanStopy> = {}): void => useStopa.setState(({ przechyl }) => ({ ...PIERWSZY, przechyl, ...zmiana }));

/** Kombinacja na rysunku. Zmiana sił potrafi skrócić ich listę, więc numer, którego już nie ma, to znowu najgorsza. */
export function numerKombinacji(u: Uklad, wybrana: number | null): number {
  const r = policzona(u);
  if (!r.ok) return 0;
  return wybrana !== null && wybrana < r.wynik.kombinacje.length ? wybrana : r.wynik.miarodajna;
}
