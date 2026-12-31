/** To, co jest otwarte i co się zapisuje: belka, konstrukcja z prętów, strop, ściana albo płyta. Kto pyta tylko o nazwę, zapis i cofanie, nie musi wiedzieć, która. */
import { useSyncExternalStore } from 'react';
import type { Projekt } from '@strzemie/silnik';
import type { Tresc } from '@strzemie/dokumenty';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import {
  cofnijPowierzchnie, otworzPowierzchnie, ponowPowierzchnie, potwierdzZapisPowierzchni, usePowierzchnia, zakonczGestPowierzchni, zamknijPowierzchnie, zmienPowierzchnie,
} from './powierzchnia.ts';
import { cofnij, otworzProjekt, ponow, potwierdzZapis, useProjekt, zakonczGest, zmienProjekt, type Zrodlo } from './projekt.ts';
import { cofnijTeczke, otworzTeczke, ponowTeczke, potwierdzZapisTeczki, useTeczka, zakonczGestTeczki, zamknijTeczke, zmienTeczke } from './teczka.ts';
import { cofnijUklad, otworzUklad, ponowUklad, potwierdzZapisUkladu, stopaNaEkranie, useUklad, zakonczGestUkladu, zamknijUklad, zmienUklad } from './uklad.ts';
import { krokPodElementem, moznaPodElementem, useMoznaPodElementem, zmienPodElementem, type Kierunek } from './w-elemencie.ts';

export type { Tresc };
/** To, co da się rozwiązać jak zadanie z mechaniki. Strop, ściana ani płyta nim nie są. */
export type BelkaAlboUklad = Projekt | Uklad;
/** Belka nigdy nie miała pola `rodzaj`. */
export const jestUkladem = (t: Tresc): t is Uklad => 'rodzaj' in t && t.rodzaj === 'uklad';
export const jestTeczka = (t: Tresc): t is Teczka => 'rodzaj' in t && t.rodzaj === 'teczka';
export const jestPowierzchnia = (t: Tresc): t is Powierzchnia => 'rodzaj' in t && t.rodzaj === 'powierzchnia';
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
  const s = usePowierzchnia.getState();
  if (s.powierzchnia) return { tresc: s.powierzchnia, zapisana: s.zapisana, zrodlo: s.zrodlo, sesja: s.sesja, zmieniony: s.przeszlosc.length > 0 };
  const t = useTeczka.getState();
  if (t.teczka) return { tresc: t.teczka, zapisana: t.zapisana, zrodlo: t.zrodlo, sesja: t.sesja, zmieniony: t.przeszlosc.length > 0 };
  const u = useUklad.getState();
  if (u.uklad) return { tresc: u.uklad, zapisana: u.zapisany, zrodlo: u.zrodlo, sesja: u.sesja, zmieniony: u.przeszlosc.length > 0 };
  const p = useProjekt.getState();
  return { tresc: p.projekt, zapisana: p.zapisany, zrodlo: p.zrodlo, sesja: p.sesja, zmieniony: p.przeszlosc.length > 0 };
}

export function naZmianeDokumentu(f: () => void): () => void {
  const koniec = [useProjekt.subscribe(f), useUklad.subscribe(f), useTeczka.subscribe(f), usePowierzchnia.subscribe(f)];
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
export const useNaEkranieStopa = (): boolean => useUklad((s) => stopaNaEkranie(s) !== null);
export const useNaEkranieUklad = (): boolean => useUklad((s) => s.uklad !== null && s.pret === null);
/** Strop na ekranie. Otwarte żebro albo płyta to na ekranie belka, a słup i stopa mają własne ekrany. */
export const naEkranieStrop = (): boolean => { const { pret, zeStropu } = useUklad.getState(); return useTeczka.getState().teczka !== null && pret === null && zeStropu === null; };
export const useNaEkranieStrop = (): boolean => {
  const [teczka, otwarty] = [useTeczka((s) => s.teczka !== null), useUklad((s) => s.pret !== null || s.zeStropu !== null)];
  return teczka && !otwarty;
};

/** Ściana albo płyta na ekranie. */
export const naEkraniePowierzchnia = (): boolean => usePowierzchnia.getState().powierzchnia !== null;
export const useNaEkraniePowierzchnia = (): boolean => usePowierzchnia((s) => s.powierzchnia !== null);

export function otworzTresc(tresc: Tresc, zrodlo: Zrodlo | null, doZapisania = false): void {
  if (jestPowierzchnia(tresc)) {
    zamknijUklad();
    zamknijTeczke();
    return otworzPowierzchnie(tresc, zrodlo, doZapisania);
  }
  zamknijPowierzchnie();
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
  if (jestPowierzchnia(tresc)) potwierdzZapisPowierzchni(tresc, zrodlo);
  else if (jestTeczka(tresc)) potwierdzZapisTeczki(tresc, zrodlo);
  else if (jestUkladem(tresc)) potwierdzZapisUkladu(tresc, zrodlo);
  else potwierdzZapis(tresc, zrodlo);
}

export function jeszczeNicNieZapisano(): void {
  if (usePowierzchnia.getState().powierzchnia) usePowierzchnia.setState({ zapisana: null });
  else if (useTeczka.getState().teczka) useTeczka.setState({ zapisana: null });
  else if (useUklad.getState().uklad) useUklad.setState({ zapisany: null });
  else useProjekt.setState({ zapisany: null });
}

/** Cały stan pracy, do którego da się wrócić razem z historią cofania. */
export function migawka(): () => void {
  const [p, u, t, s] = [useProjekt.getState(), useUklad.getState(), useTeczka.getState(), usePowierzchnia.getState()];
  return () => {
    useProjekt.setState(p);
    useUklad.setState(u);
    useTeczka.setState(t);
    usePowierzchnia.setState(s);
  };
}

export function zmienNazwe(nazwa: string): void {
  if (naEkraniePowierzchnia()) zmienPowierzchnie((s) => ({ ...s, nazwa }), 'nazwa');
  else if (useTeczka.getState().teczka) zmienTeczke((t) => ({ ...t, nazwa }), 'nazwa');
  else if (useUklad.getState().uklad) zmienUklad((u) => ({ ...u, nazwa }), 'nazwa');
  else zmienProjekt((p) => ({ ...p, nazwa }), 'nazwa');
}
/** Zamyka krok cofania w tym, co jest na ekranie. */
export function zakoncz(): void {
  zakonczGestPowierzchni();
  zakonczGestTeczki();
  zakonczGestUkladu();
  zakonczGest();
}

// W otwartym pręcie cofa się zmiany belki, a nie rysunku, który został pod spodem.
export const cofnijNaEkranie = (): void => (moznaPodElementem('przeszlosc') ? krokPodElementem('przeszlosc') : naEkraniePowierzchnia() ? cofnijPowierzchnie() : naEkranieStrop() ? cofnijTeczke() : naEkranieUklad() ? cofnijUklad() : cofnij());
export const ponowNaEkranie = (): void => (moznaPodElementem('przyszlosc') ? krokPodElementem('przyszlosc') : naEkraniePowierzchnia() ? ponowPowierzchnie() : naEkranieStrop() ? ponowTeczke() : naEkranieUklad() ? ponowUklad() : ponow());
function historiaNaEkranie(kierunek: Kierunek): readonly Tresc[] {
  if (naEkraniePowierzchnia()) return usePowierzchnia.getState()[kierunek];

  if (naEkranieStrop()) return useTeczka.getState()[kierunek];

  return naEkranieUklad() ? useUklad.getState()[kierunek] : useProjekt.getState()[kierunek];
}

const historiaDokumentu = (kierunek: Kierunek): readonly Tresc[] => [usePowierzchnia, useTeczka, useUklad].map((s) => s.getState()[kierunek]).find((h) => h.length > 0) ?? [];

export const moznaKrok = (kierunek: Kierunek): boolean => moznaPodElementem(kierunek) || historiaNaEkranie(kierunek).length > 0 || historiaDokumentu(kierunek).length > 0;

export function zrobKrok(kierunek: Kierunek): void {
  if (moznaPodElementem(kierunek) || historiaNaEkranie(kierunek).length > 0) return kierunek === 'przeszlosc' ? cofnijNaEkranie() : ponowNaEkranie();
  zmienPodElementem(kierunek === 'przeszlosc' ? cofnijNaEkranie : ponowNaEkranie);
}

function useHistoriaNaEkranie(kierunek: Kierunek): boolean {
  const podElementem = useMoznaPodElementem(kierunek);
  const [powierzchnia, strop, uklad] = [useNaEkraniePowierzchnia(), useNaEkranieStrop(), useNaEkranieUklad()];
  const [q, t, u, p] = [usePowierzchnia((s) => s[kierunek].length > 0), useTeczka((s) => s[kierunek].length > 0), useUklad((s) => s[kierunek].length > 0), useProjekt((s) => s[kierunek].length > 0)];
  return podElementem || (powierzchnia ? q : strop ? t : uklad ? u : p);
}
export const useMoznaCofnac = (): boolean => useHistoriaNaEkranie('przeszlosc');
export const useMoznaPonowic = (): boolean => useHistoriaNaEkranie('przyszlosc');
