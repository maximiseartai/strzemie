/** To, co jest otwarte i co się zapisuje: belka albo konstrukcja z prętów. Kto pyta tylko o nazwę, zapis i cofanie, nie musi wiedzieć, która. */
import { useSyncExternalStore } from 'react';
import type { Projekt } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { cofnij, otworzProjekt, ponow, potwierdzZapis, useProjekt, zakonczGest, zmienProjekt, type Zrodlo } from './projekt.ts';
import { cofnijUklad, otworzUklad, ponowUklad, potwierdzZapisUkladu, useUklad, zakonczGestUkladu, zmienUklad } from './uklad.ts';

export type Tresc = Projekt | Uklad;
/** Belka nigdy nie miała pola `rodzaj`. */
export const jestUkladem = (t: Tresc): t is Uklad => 'rodzaj' in t;

export interface Dokument {
  tresc: Tresc;
  /** Ta sama referencja co `tresc` = nic do zapisania. */
  zapisana: Tresc | null;
  zrodlo: Zrodlo | null;
  sesja: number;
  /** Czy ktoś coś w nim zmienił, odkąd go otwarto. */
  zmieniony: boolean;
}

export function dokument(): Dokument {
  const u = useUklad.getState();
  if (u.uklad) return { tresc: u.uklad, zapisana: u.zapisany, zrodlo: u.zrodlo, sesja: u.sesja, zmieniony: u.przeszlosc.length > 0 };
  const p = useProjekt.getState();
  return { tresc: p.projekt, zapisana: p.zapisany, zrodlo: p.zrodlo, sesja: p.sesja, zmieniony: p.przeszlosc.length > 0 };
}

export function naZmianeDokumentu(f: () => void): () => void {
  const [a, b] = [useProjekt.subscribe(f), useUklad.subscribe(f)];
  return () => { a(); b(); };
}

/** `wybierz` zwraca liczbę, napis, prawdę albo gotowy obiekt, a nie nowy przy każdym pytaniu. */
export function useDokument<T>(wybierz: (d: Dokument) => T): T {
  const czytaj = () => wybierz(dokument());
  return useSyncExternalStore(naZmianeDokumentu, czytaj, czytaj);
}

/** Konstrukcja na ekranie. Gdy jeden z jej prętów jest otwarty jak belka, na ekranie jest belka. */
export const naEkranieUklad = (): boolean => {
  const { uklad, pret } = useUklad.getState();
  return uklad !== null && pret === null;
};
/** Stopa jest osobnym dokumentem z kawałkiem słupa, więc wystarczy, że w nim jest. */
export const jestStopa = (u: Uklad | null): boolean => u?.elementy?.some((e) => e.rodzaj === 'stopa') ?? false;
export const useNaEkranieStopa = (): boolean => useUklad((s) => jestStopa(s.uklad));
export const useNaEkranieUklad = (): boolean => useUklad((s) => s.uklad !== null && s.pret === null);

export function otworzTresc(tresc: Tresc, zrodlo: Zrodlo | null, doZapisania = false): void {
  if (jestUkladem(tresc)) otworzUklad(tresc, zrodlo, doZapisania);
  else otworzProjekt(tresc, zrodlo, doZapisania);
}

export function potwierdz(tresc: Tresc, zrodlo: Zrodlo): void {
  if (jestUkladem(tresc)) potwierdzZapisUkladu(tresc, zrodlo);
  else potwierdzZapis(tresc, zrodlo);
}

/** Cały stan pracy, do którego da się wrócić razem z historią cofania. */
export function migawka(): () => void {
  const [p, u] = [useProjekt.getState(), useUklad.getState()];
  return () => {
    useProjekt.setState(p);
    useUklad.setState(u);
  };
}

export function zmienNazwe(nazwa: string): void {
  if (useUklad.getState().uklad) zmienUklad((u) => ({ ...u, nazwa }), 'nazwa');
  else zmienProjekt((p) => ({ ...p, nazwa }), 'nazwa');
}
/** Zamyka krok cofania w tym, co jest na ekranie. */
export function zakoncz(): void {
  zakonczGestUkladu();
  zakonczGest();
}

// W otwartym pręcie cofa się zmiany belki, a nie rysunku, który został pod spodem.
export const cofnijNaEkranie = (): void => (naEkranieUklad() ? cofnijUklad() : cofnij());
export const ponowNaEkranie = (): void => (naEkranieUklad() ? ponowUklad() : ponow());
export const useMoznaCofnac = (): boolean => {
  const uklad = useNaEkranieUklad();
  const [a, b] = [useUklad((s) => s.przeszlosc.length > 0), useProjekt((s) => s.przeszlosc.length > 0)];
  return uklad ? a : b;
};
export const useMoznaPonowic = (): boolean => {
  const uklad = useNaEkranieUklad();
  const [a, b] = [useUklad((s) => s.przyszlosc.length > 0), useProjekt((s) => s.przyszlosc.length > 0)];
  return uklad ? a : b;
};
