/** Ściana albo płyta i historia jej zmian. Program ma na ekranie jeden dokument: tę powierzchnię, konstrukcję ze `stan/uklad.ts` albo belkę ze `stan/projekt.ts`. */
import { create } from './magazyn.ts';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import { useProjekt, type Zrodlo } from './projekt.ts';
import { wymagane } from '@strzemie/silnik/krotki';

interface StanPowierzchni {
  /** null = na ekranie jest coś innego. */
  powierzchnia: Powierzchnia | null;
  /** Jak w `stan/projekt.ts`: wersja, której nie trzeba zapisywać. */
  zapisana: Powierzchnia | null;
  zrodlo: Zrodlo | null;
  sesja: number;
  przeszlosc: Powierzchnia[];
  przyszlosc: Powierzchnia[];
  gest: string | null;
}

const LIMIT_HISTORII = 200;
const PUSTY: StanPowierzchni = { powierzchnia: null, zapisana: null, zrodlo: null, sesja: 0, przeszlosc: [], przyszlosc: [], gest: null };

export const usePowierzchnia = create<StanPowierzchni>(() => PUSTY);

/** Zmienia powierzchnię. Zmiany z tym samym `gest` tworzą jeden krok cofania, aż do `zakonczGestPowierzchni`. */
export function zmienPowierzchnie(zmiana: (p: Powierzchnia) => Powierzchnia, gest: string | null = null): void {
  usePowierzchnia.setState((s) => {
    if (!s.powierzchnia) return s;
    const powierzchnia = zmiana(s.powierzchnia);
    if (powierzchnia === s.powierzchnia) return s;
    const kontynuacja = gest !== null && gest === s.gest;
    return { powierzchnia, gest, przeszlosc: kontynuacja ? s.przeszlosc : [...s.przeszlosc, s.powierzchnia].slice(-LIMIT_HISTORII), przyszlosc: [] };
  });
}

export const zakonczGestPowierzchni = (): void => { if (usePowierzchnia.getState().gest !== null) usePowierzchnia.setState({ gest: null }); };

/** Przerwany gest nie zostawia śladu, także w historii. */
export function odwolajGestPowierzchni(): void {
  usePowierzchnia.setState((s) => (s.gest !== null && s.przeszlosc.length > 0 ? { powierzchnia: wymagane(s.przeszlosc.at(-1), 'poprzedni stan'), przeszlosc: s.przeszlosc.slice(0, -1), gest: null } : s));
}

export function cofnijPowierzchnie(): void {
  usePowierzchnia.setState((s) => {
    const powierzchnia = s.przeszlosc.at(-1);
    return powierzchnia && s.powierzchnia ? { powierzchnia, gest: null, przeszlosc: s.przeszlosc.slice(0, -1), przyszlosc: [s.powierzchnia, ...s.przyszlosc] } : s;
  });
}

export function ponowPowierzchnie(): void {
  usePowierzchnia.setState((s) => {
    const [powierzchnia, ...reszta] = s.przyszlosc;
    return powierzchnia && s.powierzchnia ? { powierzchnia, gest: null, przeszlosc: [...s.przeszlosc, s.powierzchnia], przyszlosc: reszta } : s;
  });
}

let ostatniaSesja = 0;

export function otworzPowierzchnie(powierzchnia: Powierzchnia, zrodlo: Zrodlo | null = null, doZapisania = false): void {
  ostatniaSesja++;
  usePowierzchnia.setState({ ...PUSTY, powierzchnia, zrodlo, sesja: ostatniaSesja, zapisana: doZapisania ? null : powierzchnia });
}

/** Na ekran wchodzi inny dokument. */
export const zamknijPowierzchnie = (): void => { if (usePowierzchnia.getState().powierzchnia) usePowierzchnia.setState(PUSTY); };

export const potwierdzZapisPowierzchni = (zapisana: Powierzchnia, zrodlo: Zrodlo): void => usePowierzchnia.setState({ zapisana, zrodlo });

// Otwarta belka jest od tej chwili dokumentem.
useProjekt.subscribe((s, przed) => { if (s.sesja !== przed.sesja) zamknijPowierzchnie(); });
