/** Projekt i historia zmian. Jedyny właściciel tego, co użytkownik zbudował. */
import { create } from 'zustand';
import { projektStartowy, type Projekt } from '@strzemie/silnik';

/** Zapis na serwerze, z którego pochodzi projekt. `rewizja` chroni przed nadpisaniem zmian z innego okna. */
export interface Zrodlo {
  id: string;
  rewizja: number;
}

interface StanProjektu {
  projekt: Projekt;
  /** Projekt w postaci ostatnio zapisanej na serwerze. Ta sama referencja co `projekt` = nic do zapisania. */
  zapisany: Projekt | null;
  zrodlo: Zrodlo | null;
  przeszlosc: Projekt[];
  przyszlosc: Projekt[];
  /** Klucz trwającego gestu. Zmiany z tym samym kluczem tworzą jeden krok cofania. */
  gest: string | null;
}

const LIMIT_HISTORII = 200;

export const useProjekt = create<StanProjektu>(() => ({
  projekt: projektStartowy(),
  zapisany: null,
  zrodlo: null,
  przeszlosc: [],
  przyszlosc: [],
  gest: null,
}));

/**
 * Zmienia projekt. Podczas przeciągania podaj `gest`, na przykład `przesun:q-1`: całe przeciągnięcie cofa się jednym krokiem.
 * Gest kończy `zakonczGest`.
 */
export function zmienProjekt(zmiana: (p: Projekt) => Projekt, gest: string | null = null): void {
  useProjekt.setState((s) => {
    const projekt = zmiana(s.projekt);
    if (projekt === s.projekt) return s;
    const kontynuacja = gest !== null && gest === s.gest;
    return {
      projekt,
      gest,
      przeszlosc: kontynuacja ? s.przeszlosc : [...s.przeszlosc, s.projekt].slice(-LIMIT_HISTORII),
      przyszlosc: [],
    };
  });
}

export const zakonczGest = (): void => useProjekt.setState({ gest: null });

export function cofnij(): void {
  useProjekt.setState((s) => {
    const projekt = s.przeszlosc.at(-1);
    if (!projekt) return s;
    return { projekt, gest: null, przeszlosc: s.przeszlosc.slice(0, -1), przyszlosc: [s.projekt, ...s.przyszlosc] };
  });
}

export function ponow(): void {
  useProjekt.setState((s) => {
    const [projekt, ...reszta] = s.przyszlosc;
    if (!projekt) return s;
    return { projekt, gest: null, przeszlosc: [...s.przeszlosc, s.projekt], przyszlosc: reszta };
  });
}

/** Otwiera inny projekt i czyści historię. */
export function otworzProjekt(projekt: Projekt, zrodlo: Zrodlo | null): void {
  useProjekt.setState({
    projekt, zrodlo, zapisany: zrodlo ? projekt : null, przeszlosc: [], przyszlosc: [], gest: null,
  });
}

/** Serwer potwierdził zapis tej konkretnej wersji. Zmiany zrobione w trakcie zapisu zostają niezapisane. */
export const potwierdzZapis = (zapisany: Projekt, zrodlo: Zrodlo): void => useProjekt.setState({ zapisany, zrodlo });
