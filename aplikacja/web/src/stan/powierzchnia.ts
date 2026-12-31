/** Ściana albo płyta i historia jej zmian. Program ma na ekranie jeden dokument: tę powierzchnię, konstrukcję ze `stan/uklad.ts` albo belkę ze `stan/projekt.ts`. */
import { BEZ_HISTORII, historiaZ, krokiW, type PolaHistorii } from './kroki.ts';
import { create } from './magazyn.ts';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import { useProjekt, type Zrodlo } from './projekt.ts';

interface StanPowierzchni extends PolaHistorii<Powierzchnia> {
  /** null = na ekranie jest coś innego. */
  powierzchnia: Powierzchnia | null;
  /** Jak w `stan/projekt.ts`: wersja, której nie trzeba zapisywać. */
  zapisana: Powierzchnia | null;
  zrodlo: Zrodlo | null;
  sesja: number;
}

const PUSTY: StanPowierzchni = { ...BEZ_HISTORII, powierzchnia: null, zapisana: null, zrodlo: null, sesja: 0 };

export const usePowierzchnia = create<StanPowierzchni>(() => PUSTY);

export const krokiPowierzchni = krokiW(usePowierzchnia, (s) => s.powierzchnia && historiaZ(s.powierzchnia, s), ({ teraz, ...h }) => ({ powierzchnia: teraz, ...h }));

export const { zmien: zmienPowierzchnie, przerwij: odwolajGestPowierzchni } = krokiPowierzchni;
export const zakonczGestPowierzchni = (): void => krokiPowierzchni.zakoncz();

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
