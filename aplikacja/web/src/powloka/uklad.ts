/** Szerokości pasków: te, które wybrał użytkownik, i te, które się teraz mieszczą. */
import { useMemo } from 'react';
import { create } from 'zustand';
import { useWidok } from '../stan/widok.ts';
import { useOkno, useZapytanie } from '../ui/kursor.tsx';
import { REM } from '../ui/rem.ts';

export type Uklad = 'szeroki' | 'sredni';

export const SZEROKI_OD = 68.75;

/** Te same progi stoją w zapytaniach `@media` tego katalogu. */
export function useUklad(): Uklad {
  const szeroki = useZapytanie(`(min-width: ${SZEROKI_OD}em)`);
  return szeroki ? 'szeroki' : 'sredni';
}

/** `dol` to prawy pasek w średnim oknie: leży wtedy pod bryłą i ma wysokość zamiast szerokości. */
export type IdPaska = 'lewy' | 'prawy' | 'dol';
type Wymiary = Record<IdPaska, number>;

interface Zakres {
  domyslnie: number;
  najmniej: number;
  najwiecej: number;
}

/** W rem, więc paski rosną razem z pismem ustawionym w przeglądarce. */
export const ZAKRES: Record<IdPaska, Zakres> = {
  lewy: { domyslnie: 20, najmniej: 17.5, najwiecej: 30 },
  prawy: { domyslnie: 22.5, najmniej: 20, najwiecej: 35 },
  dol: { domyslnie: 20, najmniej: 12.5, najwiecej: 60 },
};
/** Belka dostaje zawsze co najmniej tyle, rem. */
const NA_BELKE = 30;
/** Pasek pod bryłą zajmuje najwyżej taką część okna. */
const NAJWYZEJ_OKNA = 0.6;
/** Pasek trzyma się swojego minimum, a znika dopiero poniżej jego połowy. */
const ZAPADKA = 0.5;

export interface Okno {
  /** px */
  szerokosc: number;
  wysokosc: number;
  uklad: Uklad;
  lewy: boolean;
  prawy: boolean;
}

const przytnij = (v: number, najmniej: number, najwiecej: number): number => Math.max(najmniej, Math.min(v, najwiecej));
const wZakresie = (id: IdPaska, v: number): number => przytnij(v, ZAKRES[id].najmniej, ZAKRES[id].najwiecej);

/**
 * Szerokości, które mieszczą się w oknie, rem. Gdy brakuje miejsca, najpierw zwęża się prawy pasek, potem lewy. Wybór użytkownika się przy tym
 * nie zmienia, więc po powiększeniu okna wraca.
 */
export function zmiesc(wybrane: Wymiary, okno: Okno, rem = REM): Wymiary {
  const wolne = okno.szerokosc / rem - NA_BELKE;
  const obok = okno.uklad === 'szeroki' && okno.lewy && okno.prawy;
  const prawy = przytnij(wybrane.prawy, ZAKRES.prawy.najmniej, wolne - (obok ? wybrane.lewy : 0));
  return {
    prawy,
    lewy: przytnij(wybrane.lewy, ZAKRES.lewy.najmniej, wolne - (obok ? prawy : 0)),
    dol: przytnij(wybrane.dol, ZAKRES.dol.najmniej, (NAJWYZEJ_OKNA * okno.wysokosc) / rem),
  };
}

/** Do ilu da się teraz rozciągnąć pasek, rem. Drugi mu nie ustępuje, bo ciągnie się tylko jedną krawędź. */
export function najwiecej(id: IdPaska, wybrane: Wymiary, okno: Okno, rem = REM): number {
  const teraz = zmiesc(wybrane, okno, rem);
  const drugi = okno.uklad !== 'szeroki' ? 0 : id === 'lewy' ? (okno.prawy ? teraz.prawy : 0) : okno.lewy ? teraz.lewy : 0;
  const miejsce = id === 'dol' ? (NAJWYZEJ_OKNA * okno.wysokosc) / rem : okno.szerokosc / rem - NA_BELKE - drugi;
  return Math.max(ZAKRES[id].najmniej, Math.min(ZAKRES[id].najwiecej, miejsce));
}

/** Czy pasek pociągnięty do tej szerokości ma zniknąć. */
export const znika = (id: IdPaska, chciana: number): boolean => chciana < ZAPADKA * ZAKRES[id].najmniej;

// ---------------------------------------------------------------- pamięć

const KLUCZ = 'strzemie-paski';

/** Zapis bywa uszkodzony, z innej wersji albo niedostępny. Każda zła wartość wraca wtedy do domyślnej, osobno. */
export function odczytaj(zapis: string | null): Wymiary & { lewySchowany: boolean } {
  let dane: Partial<Record<string, unknown>> = {};
  try {
    const wczytane: unknown = JSON.parse(zapis ?? '{}');
    if (typeof wczytane === 'object' && wczytane !== null) dane = wczytane as typeof dane;
  } catch { /* zostają wartości domyślne */ }
  const wymiar = (id: IdPaska): number => {
    const v = dane[id];
    return typeof v === 'number' && Number.isFinite(v) ? wZakresie(id, v) : ZAKRES[id].domyslnie;
  };
  return { lewy: wymiar('lewy'), prawy: wymiar('prawy'), dol: wymiar('dol'), lewySchowany: dane.lewySchowany === true };
}

/** Przeglądarka z zablokowaną pamięcią rzuca wyjątek już przy samym dostępie. */
function pamiec<T>(zrob: (p: Storage) => T): T | null {
  try {
    return zrob(globalThis.localStorage);
  } catch {
    return null;
  }
}

const zapamietane = odczytaj(pamiec((p) => p.getItem(KLUCZ)));

interface StanPaskow {
  /** Wybrane przez użytkownika, rem. */
  wybrane: Wymiary;
  /** Krawędź, którą ktoś teraz ciągnie. */
  wReku: IdPaska | null;
  /** Czy pasek naprawdę idzie za ręką. Przy zapadce ręka jest już dalej, a pasek stoi na minimum albo znika. */
  idzie: boolean;
}

export const usePaski = create<StanPaskow>(() => ({ wybrane: { lewy: zapamietane.lewy, prawy: zapamietane.prawy, dol: zapamietane.dol }, wReku: null, idzie: false }));
useWidok.setState({ lewySchowany: zapamietane.lewySchowany });

function zapamietaj(): void {
  const { wybrane, wReku } = usePaski.getState();
  // W trakcie ciągnięcia zmienia się co klatkę, a zapis należy się temu, na czym ktoś się zatrzymał.
  if (wReku === null) pamiec((p) => p.setItem(KLUCZ, JSON.stringify({ ...wybrane, lewySchowany: useWidok.getState().lewySchowany })));
}
usePaski.subscribe((s, przed) => { if (s.wybrane !== przed.wybrane || s.wReku !== przed.wReku) zapamietaj(); });
useWidok.subscribe((s, przed) => { if (s.lewySchowany !== przed.lewySchowany) zapamietaj(); });

export const ustawWymiar = (id: IdPaska, rem: number): void => usePaski.setState(({ wybrane }) => ({ wybrane: { ...wybrane, [id]: wZakresie(id, rem) } }));

// ---------------------------------------------------------------- ekran

export function useOknoPaskow(): Okno {
  const { szerokosc, wysokosc } = useOkno();
  const uklad = useUklad();
  const lewy = useWidok((s) => !s.lewySchowany);
  const prawy = useWidok((s) => s.panel !== null);
  return useMemo(() => ({ szerokosc, wysokosc, uklad, lewy, prawy }), [szerokosc, wysokosc, uklad, lewy, prawy]);
}

const naPx = ({ lewy, prawy, dol }: Wymiary): Wymiary => ({ lewy: Math.round(lewy * REM), prawy: Math.round(prawy * REM), dol: Math.round(dol * REM) });

/** Rzeczywiste wymiary pasków, px. */
export function useWymiaryPaskow(): Wymiary {
  const wybrane = usePaski((s) => s.wybrane);
  const okno = useOknoPaskow();
  return useMemo(() => naPx(zmiesc(wybrane, okno)), [wybrane, okno]);
}

const WASKI_RYSUNEK = 34;

interface Zasloniete {
  zaslonieteLewo: number;
  zaslonietePrawo: number;
  zaslonietyDol: number;
}

export interface MiejsceNaRysunek extends Zasloniete {
  szerokosc: number;
  waski: boolean;
}

export function miejsceNaRysunek(okno: Okno, wybrane: Wymiary): MiejsceNaRysunek {
  const { lewy, prawy, dol } = naPx(zmiesc(wybrane, okno));
  const zaslonieteLewo = okno.lewy ? lewy : 0;
  const zaslonietePrawo = okno.uklad === 'szeroki' && okno.prawy ? prawy : 0;
  const szerokosc = okno.szerokosc - zaslonieteLewo - zaslonietePrawo;

  return { zaslonieteLewo, zaslonietePrawo, zaslonietyDol: okno.uklad === 'sredni' && okno.prawy ? dol : 0, szerokosc, waski: szerokosc < WASKI_RYSUNEK * REM };
}

function useMiejsceNaRysunek(): MiejsceNaRysunek {
  const wybrane = usePaski((s) => s.wybrane);
  const okno = useOknoPaskow();

  return useMemo(() => miejsceNaRysunek(okno, wybrane), [okno, wybrane]);
}

export const useSzerokoscRysunku = (): number => useMiejsceNaRysunek().szerokosc;

export const useWaskiRysunek = (): boolean => useMiejsceNaRysunek().waski;

/** Ile środka ekranu zasłaniają teraz paski, px, i czy ktoś ciągnie krawędź. Bierze to kamera i każdy widok, który ustępuje im miejsca. */
export function useZasloniete(): Zasloniete & { krawedzWReku: boolean } {
  const { zaslonieteLewo, zaslonietePrawo, zaslonietyDol } = useMiejsceNaRysunek();
  const krawedzWReku = usePaski((s) => s.idzie);

  return { zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku };
}
