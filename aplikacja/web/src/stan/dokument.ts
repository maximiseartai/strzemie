/** To, co jest otwarte i co się zapisuje: belka, konstrukcja z prętów albo strop. Kto pyta tylko o nazwę, zapis i cofanie, nie musi wiedzieć, która. */
import { useSyncExternalStore } from 'react';
import type { Projekt } from '@strzemie/silnik';
import type { Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { cofnij, otworzProjekt, ponow, potwierdzZapis, useProjekt, zakonczGest, zmienProjekt, type Zrodlo } from './projekt.ts';
import { cofnijTeczke, otworzTeczke, ponowTeczke, potwierdzZapisTeczki, useTeczka, zakonczGestTeczki, zamknijTeczke, zmienTeczke } from './teczka.ts';
import { cofnijUklad, otworzUklad, ponowUklad, potwierdzZapisUkladu, useUklad, zakonczGestUkladu, zamknijUklad, zmienUklad } from './uklad.ts';

export type Tresc = Projekt | Uklad | Teczka;
/** To, co da się rozwiązać jak zadanie z mechaniki. Strop składa się z wielu belek, więc nim nie jest. */
export type BelkaAlboUklad = Exclude<Tresc, Teczka>;
/** Belka nigdy nie miała pola `rodzaj`. */
export const jestUkladem = (t: Tresc): t is Uklad => 'rodzaj' in t && t.rodzaj === 'uklad';
export const jestTeczka = (t: Tresc): t is Teczka => 'rodzaj' in t && t.rodzaj === 'teczka';
export const jestBelka = (t: Tresc): t is Projekt => !('rodzaj' in t);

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
  const t = useTeczka.getState();
  if (t.teczka) return { tresc: t.teczka, zapisana: t.zapisana, zrodlo: t.zrodlo, sesja: t.sesja, zmieniony: t.przeszlosc.length > 0 };
  const u = useUklad.getState();
  if (u.uklad) return { tresc: u.uklad, zapisana: u.zapisany, zrodlo: u.zrodlo, sesja: u.sesja, zmieniony: u.przeszlosc.length > 0 };
  const p = useProjekt.getState();
  return { tresc: p.projekt, zapisana: p.zapisany, zrodlo: p.zrodlo, sesja: p.sesja, zmieniony: p.przeszlosc.length > 0 };
}

export function naZmianeDokumentu(f: () => void): () => void {
  const koniec = [useProjekt.subscribe(f), useUklad.subscribe(f), useTeczka.subscribe(f)];
  return () => koniec.forEach((k) => k());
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
/** Strop na ekranie. Otwarte żebro albo płyta to na ekranie belka. */
export const naEkranieStrop = (): boolean => useTeczka.getState().teczka !== null && useUklad.getState().pret === null;
export const useNaEkranieStrop = (): boolean => {
  const [teczka, pret] = [useTeczka((s) => s.teczka !== null), useUklad((s) => s.pret !== null)];
  return teczka && !pret;
};

export function otworzTresc(tresc: Tresc, zrodlo: Zrodlo | null, doZapisania = false): void {
  if (jestTeczka(tresc)) {
    zamknijUklad();
    otworzTeczke(tresc, zrodlo, doZapisania);
  } else if (jestUkladem(tresc)) {
    zamknijTeczke();
    otworzUklad(tresc, zrodlo, doZapisania);
  } else {
    zamknijUklad();
    otworzProjekt(tresc, zrodlo, doZapisania);
  }
}

export function potwierdz(tresc: Tresc, zrodlo: Zrodlo): void {
  if (jestTeczka(tresc)) potwierdzZapisTeczki(tresc, zrodlo);
  else if (jestUkladem(tresc)) potwierdzZapisUkladu(tresc, zrodlo);
  else potwierdzZapis(tresc, zrodlo);
}

/** Cały stan pracy, do którego da się wrócić razem z historią cofania. */
export function migawka(): () => void {
  const [p, u, t] = [useProjekt.getState(), useUklad.getState(), useTeczka.getState()];
  return () => {
    useProjekt.setState(p);
    useUklad.setState(u);
    useTeczka.setState(t);
  };
}

export function zmienNazwe(nazwa: string): void {
  if (useTeczka.getState().teczka) zmienTeczke((t) => ({ ...t, nazwa }), 'nazwa');
  else if (useUklad.getState().uklad) zmienUklad((u) => ({ ...u, nazwa }), 'nazwa');
  else zmienProjekt((p) => ({ ...p, nazwa }), 'nazwa');
}
/** Zamyka krok cofania w tym, co jest na ekranie. */
export function zakoncz(): void {
  zakonczGestTeczki();
  zakonczGestUkladu();
  zakonczGest();
}

// W otwartym pręcie cofa się zmiany belki, a nie rysunku, który został pod spodem.
export const cofnijNaEkranie = (): void => (naEkranieStrop() ? cofnijTeczke() : naEkranieUklad() ? cofnijUklad() : cofnij());
export const ponowNaEkranie = (): void => (naEkranieStrop() ? ponowTeczke() : naEkranieUklad() ? ponowUklad() : ponow());
function useHistoriaNaEkranie(kierunek: 'przeszlosc' | 'przyszlosc'): boolean {
  const [strop, uklad] = [useNaEkranieStrop(), useNaEkranieUklad()];
  const [t, u, p] = [useTeczka((s) => s[kierunek].length > 0), useUklad((s) => s[kierunek].length > 0), useProjekt((s) => s[kierunek].length > 0)];
  return strop ? t : uklad ? u : p;
}
export const useMoznaCofnac = (): boolean => useHistoriaNaEkranie('przeszlosc');
export const useMoznaPonowic = (): boolean => useHistoriaNaEkranie('przyszlosc');
