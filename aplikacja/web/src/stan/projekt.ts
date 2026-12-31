/** Projekt i historia zmian. Jedyny właściciel tego, co użytkownik zbudował. */
import { BEZ_HISTORII, historiaZ, krokiW, type Edycja, type Okno, type PolaHistorii, type Zmien } from './kroki.ts';
import { create } from './magazyn.ts';
import { projektStartowy, type Projekt } from '@strzemie/silnik';
import { przeliczStropy } from '../strop/edycja.ts';
import { z } from 'zod';

/** Zapis na serwerze, z którego pochodzi projekt. `rewizja` chroni przed nadpisaniem zmian z innego okna. */
export const zZrodlo = z.object({ id: z.string(), rewizja: z.number() });

export type Zrodlo = z.infer<typeof zZrodlo>;

interface StanProjektu extends PolaHistorii<Projekt> {
  projekt: Projekt;
  /** Ostatnia wersja, której nie trzeba zapisywać: z serwera albo gotowa belka, zanim ktoś ją zmieni. Ta sama referencja co `projekt` = nic do zapisania. */
  zapisany: Projekt | null;
  zrodlo: Zrodlo | null;
  /** Rośnie przy każdym otwarciu innego projektu. Zapis, który skończył się po zmianie projektu, poznaje po niej, że już go nie dotyczy. */
  sesja: number;
  okno: Okno<Projekt> | null;
}

const startowy = projektStartowy();

export const useProjekt = create<StanProjektu>(() => ({ ...BEZ_HISTORII, projekt: startowy, zapisany: startowy, zrodlo: null, sesja: 0, okno: null }));

export const krokiSamejBelki = krokiW(useProjekt, (s) => historiaZ(s.projekt, s), ({ teraz, ...h }) => ({ projekt: teraz, ...h }));

const edycja = (): Edycja<Projekt> => useProjekt.getState().okno ?? krokiSamejBelki;

/**
 * Zmienia projekt. Podczas przeciągania podaj `gest`, na przykład `przesun:q-1`: całe przeciągnięcie cofa się jednym krokiem.
 * Gest kończy `zakonczGest`.
 */
export const zmienProjekt: Zmien<Projekt> = (zmiana, gest, od) => edycja().zmien((p) => przeliczStropy(zmiana(p), p), gest, od);

export const zakonczGest = (): void => edycja().zakoncz();

export const odwolajGestBelki = (gest?: string): void => edycja().przerwij(gest);

export const powrotSprzedGestu = (): (() => void) | null => edycja().powrotSprzedGestu();

export const cofnij = (): void => edycja().cofnij();

export const ponow = (): void => edycja().ponow();

// Osobny licznik, bo powrót do poprzedniego projektu przywraca też jego numer.
let ostatniaSesja = 0;

/** Otwiera inny projekt i czyści historię. `doZapisania`, gdy tej wersji nie ma jeszcze na serwerze, a jest czyjąś pracą. */
export function otworzProjekt(projekt: Projekt, zrodlo: Zrodlo | null, doZapisania = false, okno: Okno<Projekt> | null = null): void {
  ostatniaSesja++;
  useProjekt.setState({ ...BEZ_HISTORII, projekt, zrodlo, zapisany: doZapisania ? null : projekt, sesja: ostatniaSesja, okno });
}

/** Serwer potwierdził zapis tej konkretnej wersji. Zmiany zrobione w trakcie zapisu zostają niezapisane. */
export const potwierdzZapis = (zapisany: Projekt, zrodlo: Zrodlo): void => useProjekt.setState({ zapisany, zrodlo });
