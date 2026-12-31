/**
 * Strop i historia jego zmian. Program ma na ekranie jeden dokument: tę teczkę, konstrukcję ze `stan/uklad.ts` albo belkę ze `stan/projekt.ts`.
 * Płyta, żebro i podciąg otwierają się jak belka tą samą drogą co pręt ramy, przez `pret` w `stan/uklad.ts`, a słup i stopa przez `zeStropu`.
 */
import { BEZ_HISTORII, historiaZ, krokiW, type PolaHistorii } from './kroki.ts';
import { create } from './magazyn.ts';
import type { Teczka } from '@strzemie/strop';
import { useProjekt, type Zrodlo } from './projekt.ts';
import { pokazPodElementem, useUklad } from './uklad.ts';

interface StanTeczki extends PolaHistorii<Teczka> {
  /** null = na ekranie jest belka albo konstrukcja. */
  teczka: Teczka | null;
  /** Jak w `stan/projekt.ts`: wersja, której nie trzeba zapisywać. */
  zapisana: Teczka | null;
  zrodlo: Zrodlo | null;
  sesja: number;
  /** Strop sprzed ostatniej zmiany. Przy siłach stoi, o ile się od niej różnią. null = nie ma czego porównać. */
  przed: Teczka | null;
}

const PUSTY: StanTeczki = { ...BEZ_HISTORII, teczka: null, zapisana: null, zrodlo: null, sesja: 0, przed: null };

export const useTeczka = create<StanTeczki>(() => PUSTY);

function sprzedOstatniejZmiany(teraz: Teczka, przedGestem: Teczka | undefined, s: StanTeczki): Teczka | null {
  if (teraz === s.teczka) return s.przed;

  if (przedGestem) return przedGestem;

  return teraz === s.przedGestem?.teraz ? null : s.teczka;
}

export const krokiTeczki = krokiW(
  useTeczka, (s) => s.teczka && historiaZ(s.teczka, s),
  ({ teraz, ...h }, s) => ({ teczka: teraz, ...h, przed: sprzedOstatniejZmiany(teraz, h.przedGestem?.teraz, s) }),
);

export const { zmien: zmienTeczke, przerwij: odwolajGestTeczki } = krokiTeczki;
export const zakonczGestTeczki = (): void => krokiTeczki.zakoncz();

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

useProjekt.subscribe((s, przed) => {
  if (s.sesja !== przed.sesja && s.okno === null) zamknijTeczke();
});

useTeczka.subscribe((s, przed) => { if (s.teczka && s.sesja === przed.sesja) pokazPodElementem({ dokument: s.teczka, gest: s.gest }, { dokument: przed.teczka, gest: przed.gest }); });
