/** Projekt i historia zmian. Jedyny właściciel tego, co użytkownik zbudował. */
import { create } from './magazyn.ts';
import { projektStartowy, type Projekt } from '@strzemie/silnik';
import { z } from 'zod';

/** Zapis na serwerze, z którego pochodzi projekt. `rewizja` chroni przed nadpisaniem zmian z innego okna. */
export const zZrodlo = z.object({ id: z.string(), rewizja: z.number() });

export type Zrodlo = z.infer<typeof zZrodlo>;

interface StanProjektu {
  projekt: Projekt;
  /** Ostatnia wersja, której nie trzeba zapisywać: z serwera albo gotowa belka, zanim ktoś ją zmieni. Ta sama referencja co `projekt` = nic do zapisania. */
  zapisany: Projekt | null;
  zrodlo: Zrodlo | null;
  /** Rośnie przy każdym otwarciu innego projektu. Zapis, który skończył się po zmianie projektu, poznaje po niej, że już go nie dotyczy. */
  sesja: number;
  przeszlosc: Projekt[];
  przyszlosc: Projekt[];
  /** Klucz trwającego gestu. Zmiany z tym samym kluczem tworzą jeden krok cofania. */
  gest: string | null;
}

const LIMIT_HISTORII = 200;

const startowy = projektStartowy();

export const useProjekt = create<StanProjektu>(() => ({
  projekt: startowy,
  zapisany: startowy,
  zrodlo: null,
  sesja: 0,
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

// Osobny licznik, bo powrót do poprzedniego projektu przywraca też jego numer.
let ostatniaSesja = 0;

/** Otwiera inny projekt i czyści historię. `doZapisania`, gdy tej wersji nie ma jeszcze na serwerze, a jest czyjąś pracą. */
export function otworzProjekt(projekt: Projekt, zrodlo: Zrodlo | null, doZapisania = false): void {
  ostatniaSesja++;
  useProjekt.setState({
    projekt, zrodlo, zapisany: doZapisania ? null : projekt, sesja: ostatniaSesja, przeszlosc: [], przyszlosc: [], gest: null,
  });
}

/** Serwer potwierdził zapis tej konkretnej wersji. Zmiany zrobione w trakcie zapisu zostają niezapisane. */
export const potwierdzZapis = (zapisany: Projekt, zrodlo: Zrodlo): void => useProjekt.setState({ zapisany, zrodlo });
