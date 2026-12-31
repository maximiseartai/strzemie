/**
 * Strop i historia jego zmian. Program ma na ekranie jeden dokument: tę teczkę, konstrukcję ze `stan/uklad.ts` albo belkę ze `stan/projekt.ts`.
 * Płyta, żebro i podciąg otwierają się jak belka tą samą drogą co pręt ramy, przez `pret` w `stan/uklad.ts`, a słup i stopa przez `zeStropu`.
 */
import { create } from './magazyn.ts';
import { teSame } from '@strzemie/edycja/slad';
import type { Teczka } from '@strzemie/strop';
import { useProjekt, type Zrodlo } from './projekt.ts';
import { useUklad } from './uklad.ts';
import { wymagane } from '@strzemie/silnik/krotki';

interface StanTeczki {
  /** null = na ekranie jest belka albo konstrukcja. */
  teczka: Teczka | null;
  /** Jak w `stan/projekt.ts`: wersja, której nie trzeba zapisywać. */
  zapisana: Teczka | null;
  zrodlo: Zrodlo | null;
  sesja: number;
  przeszlosc: Teczka[];
  przyszlosc: Teczka[];
  gest: string | null;
  /** Strop sprzed ostatniej zmiany. Przy siłach stoi, o ile się od niej różnią. null = nie ma czego porównać. */
  przed: Teczka | null;
}

const LIMIT_HISTORII = 200;
const PUSTY: StanTeczki = { teczka: null, zapisana: null, zrodlo: null, sesja: 0, przeszlosc: [], przyszlosc: [], gest: null, przed: null };

export const useTeczka = create<StanTeczki>(() => PUSTY);

/** Zmienia strop. Zmiany z tym samym `gest` tworzą jeden krok cofania, aż do `zakonczGestTeczki`. */
export function zmienTeczke(zmiana: (t: Teczka) => Teczka, gest: string | null = null): void {
  useTeczka.setState((s) => {
    if (!s.teczka) return s;
    const teczka = zmiana(s.teczka);
    if (teczka === s.teczka) return s;
    const kontynuacja = gest !== null && gest === s.gest;
    return { teczka, gest, przeszlosc: kontynuacja ? s.przeszlosc : [...s.przeszlosc, s.teczka].slice(-LIMIT_HISTORII), przyszlosc: [], przed: kontynuacja ? s.przed : s.teczka };
  });
}

export const zakonczGestTeczki = (): void => { if (useTeczka.getState().gest !== null) useTeczka.setState({ gest: null }); };

/** Przerwany gest nie zostawia śladu, także w historii. */
export function odwolajGestTeczki(): void {
  useTeczka.setState((s) => (s.gest !== null && s.przeszlosc.length > 0 ? { teczka: wymagane(s.przeszlosc.at(-1), 'poprzedni stan'), przeszlosc: s.przeszlosc.slice(0, -1), gest: null, przed: null } : s));
}

export function cofnijTeczke(): void {
  useTeczka.setState((s) => {
    const teczka = s.przeszlosc.at(-1);
    return teczka && s.teczka ? { teczka, gest: null, przed: s.teczka, przeszlosc: s.przeszlosc.slice(0, -1), przyszlosc: [s.teczka, ...s.przyszlosc] } : s;
  });
}

export function ponowTeczke(): void {
  useTeczka.setState((s) => {
    const [teczka, ...reszta] = s.przyszlosc;
    return teczka && s.teczka ? { teczka, gest: null, przed: s.teczka, przeszlosc: [...s.przeszlosc, s.teczka], przyszlosc: reszta } : s;
  });
}

/** Praca w otwartym elemencie, którą ktoś w całości cofnął, nie zostawia pustego kroku w historii. */
export const zakonczPraceWElemencie = (): void => useTeczka.setState((s) => {
  const przedPraca = s.przeszlosc.at(-1);

  return { gest: null, ...(przedPraca && teSame(przedPraca, s.teczka) ? { teczka: przedPraca, przeszlosc: s.przeszlosc.slice(0, -1), przed: null } : {}) };
});

let ostatniaSesja = 0;

export function otworzTeczke(teczka: Teczka, zrodlo: Zrodlo | null = null, doZapisania = false): void {
  ostatniaSesja++;
  useTeczka.setState({ ...PUSTY, teczka, zrodlo, sesja: ostatniaSesja, zapisana: doZapisania ? null : teczka });
}

/** Na ekran wchodzi inny dokument. */
export const zamknijTeczke = (): void => { if (useTeczka.getState().teczka) useTeczka.setState(PUSTY); };

export const potwierdzZapisTeczki = (zapisana: Teczka, zrodlo: Zrodlo): void => useTeczka.setState({ zapisana, zrodlo });

// Otwarta konstrukcja jest od tej chwili dokumentem. Słup i stopa otwarte ze stropu też są układem, ale należą do niego.
useUklad.subscribe((s, przed) => { if (s.uklad && s.uklad !== przed.uklad && !s.zeStropu) zamknijTeczke(); });

// Otwarta zwykła belka jest od tej chwili dokumentem. Belka elementu, który otwarto ze stropu, nim nie jest: ma wtedy `pret`.
useProjekt.subscribe((s, przed) => {
  if (s.sesja !== przed.sesja && useUklad.getState().pret === null) zamknijTeczke();
});
