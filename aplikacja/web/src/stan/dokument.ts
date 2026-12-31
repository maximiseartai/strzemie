/** To, co jest otwarte i co się zapisuje: belka, konstrukcja z prętów, strop, ściana albo płyta. Kto pyta tylko o nazwę, zapis i cofanie, nie musi wiedzieć, która. */
import { useSyncExternalStore } from 'react';
import type { Projekt } from '@strzemie/silnik';
import type { Tresc } from '@strzemie/dokumenty';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { teSame } from '@strzemie/edycja/slad';
import type { Kierunek, Nawigacja } from './kroki.ts';
import { krokiPowierzchni, otworzPowierzchnie, potwierdzZapisPowierzchni, usePowierzchnia, zamknijPowierzchnie, zmienPowierzchnie } from './powierzchnia.ts';
import { krokiSamejBelki, otworzProjekt, potwierdzZapis, useProjekt, zmienProjekt, type Zrodlo } from './projekt.ts';
import { krokiTeczki, otworzTeczke, potwierdzZapisTeczki, useTeczka, zamknijTeczke, zmienTeczke } from './teczka.ts';
import { jestSamaBelkaStalowa, krokiUkladu, otworzUklad, potwierdzZapisUkladu, stopaNaEkranie, useUklad, zamknijElement, zamknijUklad, zmienUklad } from './uklad.ts';
import { wyboryDokumentu } from './wybory.ts';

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
  gest: string | null;
  mozna: Readonly<Record<Kierunek, boolean>>;
  kroki: Nawigacja;
}

type ZHistoria = Pick<ReturnType<typeof useProjekt.getState>, 'zrodlo' | 'sesja' | 'gest'> & { readonly przeszlosc: readonly Tresc[]; readonly przyszlosc: readonly Tresc[] };

const zHistoria = ({ zrodlo, sesja, gest, przeszlosc, przyszlosc }: ZHistoria) => ({ zrodlo, sesja, gest, zmieniony: przeszlosc.length > 0, mozna: { cofnij: przeszlosc.length > 0, ponow: przyszlosc.length > 0 } });

export function dokument(): Dokument {
  const s = usePowierzchnia.getState();
  if (s.powierzchnia) return { ...zHistoria(s), tresc: s.powierzchnia, zapisana: s.zapisana, kroki: krokiPowierzchni };
  const t = useTeczka.getState();
  if (t.teczka) return { ...zHistoria(t), tresc: t.teczka, zapisana: t.zapisana, kroki: krokiTeczki };
  const u = useUklad.getState();
  if (u.uklad) return { ...zHistoria(u), tresc: u.uklad, zapisana: u.zapisany, kroki: krokiUkladu };
  const p = useProjekt.getState();
  return { ...zHistoria(p), tresc: p.projekt, zapisana: p.zapisany, kroki: krokiSamejBelki };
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

export const useNaEkranieBelkaStalowa = (): boolean => useUklad((s) => s.uklad !== null && s.pret === null && jestSamaBelkaStalowa(s.uklad));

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
export const zakoncz = (): void => dokument().kroki.zakoncz();

export const przerwijNaEkranie = (gest?: string): void => dokument().kroki.przerwij(gest);

const otwartyElement = () => {
  const { pret, zeStropu } = useUklad.getState();

  return pret ?? zeStropu;
};

export function sesjaEkranu(): string {
  const { tresc, sesja } = dokument();
  const element = otwartyElement()?.element;

  return [jestBelka(tresc) ? 'belka' : tresc.rodzaj, sesja, ...(element ? [useProjekt.getState().sesja, element.id, element.nr] : [])].join(' ');
}

function widacElement() {
  const { pret, zeStropu, uklad } = useUklad.getState();
  const { projekt } = useProjekt.getState();
  const { nazwa } = dokument().tresc;

  if (pret) return { nazwa, widok: projekt, przyklad: pret.przyklad(projekt) };

  return zeStropu && uklad ? { nazwa, widok: uklad, przyklad: zeStropu.przyklad(uklad) } : null;
}

const coOtwarte = (): string => otwartyElement()?.element.id ?? '';

let naEkranie = dokument().tresc;

naZmianeDokumentu(() => {
  const { tresc } = dokument();

  if (tresc === naEkranie) return;
  wyboryDokumentu.zapamietaj(naEkranie, coOtwarte());
  naEkranie = tresc;
});

function krok(kierunek: Kierunek): void {
  const { tresc, kroki } = dokument();
  const przed = widacElement();
  kroki[kierunek]();

  if (przed && dokument().tresc !== tresc && teSame(przed, widacElement())) zamknijElement();
  wyboryDokumentu.przywroc(dokument().tresc, coOtwarte());
}

export const cofnijNaEkranie = (): void => krok('cofnij');

export const ponowNaEkranie = (): void => krok('ponow');

export const moznaKrok = (kierunek: Kierunek): boolean => dokument().mozna[kierunek];

export const useMoznaCofnac = (): boolean => useDokument((d) => d.mozna.cofnij);

export const useMoznaPonowic = (): boolean => useDokument((d) => d.mozna.ponow);
