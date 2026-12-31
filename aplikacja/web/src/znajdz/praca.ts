/** Przegląd i sprawdzanie poza wątkiem ekranu. Trwający przegląd dobiega do końca, a potem rusza najnowszy, więc przy ciąganiu wynik zmienia się na żywo. */
import { useMemo, useState } from 'react';
import { podziel, type Porcja, type WariantBelki, type Zadanie } from '@strzemie/uproszczony';
import { kolejkaPuli, kolejkaWatku, useWynikZWatku } from '../stan/kolejka-watku.ts';
import type { Ocena, Zlecenie } from '@strzemie/edycja/znajdz/projekt';
import type { Przekroj } from '@strzemie/edycja/znajdz/siatka';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
import type { Kryterium, Wskazany } from './stan.ts';
import Sprawdzacz from './sprawdzacz.ts?worker&inline';
import Szukacz from './szukacz.ts?worker&inline';
import { klucz, najlepsze, type Punkt } from '@strzemie/edycja/znajdz/wybor';

/** Wynik razem ze zleceniem, z którego powstał, żeby żadna liczba nie stała obok innego pytania. */
export interface Przeglad {
  zlecenie: Zlecenie;
  przekroje: Przekroj[];
  /** Od wysłania pierwszej porcji do odebrania ostatniej. */
  ms: number;
}

export interface UmowaPrzegladu {
  readonly pytanie: { readonly zadanie: Zadanie; readonly porcja: Porcja };
  readonly odpowiedz: Przekroj[];
}

const PORCJE_NA_WATEK = 6;

const NAJWIECEJ_WATKOW = 8;

/*
 * Wątki ruszają przy pierwszym przeglądzie, a nie razem z programem, bo silnik w kolejnym wątku spowalniał start każdej strony.
 * Ich kod jest w pliku tego widoku, więc działają też wtedy, gdy serwer się zatrzyma. Jeden rdzeń zostaje dla ekranu.
 */
const przeglady = kolejkaPuli<Zlecenie, UmowaPrzegladu>(() => new Szukacz(), {
  ile: () => Math.min(Math.max((navigator.hardwareConcurrency || 4) - 1, 1), NAJWIECEJ_WATKOW),
  podziel: ({ zadanie }, watkow) => podziel(zadanie, watkow * PORCJE_NA_WATEK).map((porcja) => ({ zadanie, porcja })),
});

export interface OstatniPrzeglad {
  readonly przeglad: Przeglad | null;
  readonly porazka: PowodPorazki | null;
}

export function usePrzeglad(zlecenie: Zlecenie): OstatniPrzeglad {
  const gotowy = useWynikZWatku(przeglady, zlecenie);

  return useMemo(() => {
    if (gotowy?.stan === 'gotowe') return { przeglad: { zlecenie: gotowy.pytanie, przekroje: gotowy.wynik.flat(), ms: gotowy.ms }, porazka: null };

    return { przeglad: null, porazka: gotowy?.stan === 'nieudane' ? gotowy.powod : null };
  }, [gotowy]);
}

// ---------------------------------------------------------------- silnik

/** Ocena żyje tak długo, jak przegląd, z którego jest wariant. */
const oceny = new WeakMap<WariantBelki, Ocena>();
export const ocenaWariantu = (w: WariantBelki): Ocena | undefined => oceny.get(w);
export const odrzucona = ({ wariant }: Punkt): boolean => (oceny.get(wariant)?.przekroczone.length ?? 0) > 0;

/** Punkty, z których wybieramy, i to, co ktoś wskazał. */
export interface DoUstalenia {
  przeglad: Przeglad;
  widoczne: Punkt[];
  kryterium: Kryterium;
  wskazany: Wskazany | null;
}

/** Wybór potwierdzony silnikiem. */
export interface Ustalone extends DoUstalenia {
  lista: Punkt[];
  odrzucone: Punkt[];
  /** Ile z widocznych belek sprawdził silnik. */
  sprawdzone: number;
  /** Belka, o której mówi odpowiedź: wskazana, a gdy nikt nic nie wskazał, pierwsza z listy. null = żadna nie wystarcza. */
  wybrana: Punkt | null;
}

/** null = silnik nie zna jeszcze którejś z belek, od których zależy wybór. */
function zeZnanych(d: DoUstalenia): Ustalone | null {
  const wskazana = d.widoczne.find((p) => klucz(p) === d.wskazany);
  const { lista, odrzucone, nieznane } = najlepsze(d.widoczne, d.kryterium, ocenaWariantu);

  if (nieznane.length > 0 || (wskazana && !ocenaWariantu(wskazana.wariant))) return null;
  // Masa z wykazu stali różni się trochę od szacunku, więc dopiero ona ustala kolejność.
  const wartosc = ({ wariant }: Punkt): number => ocenaWariantu(wariant)?.[d.kryterium === 'stal' ? 'stal' : 'koszt'] ?? 0;
  const kolejno = lista.toSorted((a, b) => (d.kryterium === 'wysokosc' ? a.h - b.h : 0) || wartosc(a) - wartosc(b));

  return { ...d, lista: kolejno, odrzucone, sprawdzone: d.widoczne.filter((p) => ocenaWariantu(p.wariant)).length, wybrana: wskazana ?? kolejno[0] ?? null };
}

interface DoSprawdzenia {
  readonly zlecenie: Zlecenie;
  readonly widoczne: readonly Punkt[];
  readonly kryterium: Kryterium;
  readonly wskazana: number | null;
  readonly znane: readonly (readonly [number, Ocena])[];
}

export interface UmowaSprawdzenia {
  readonly pytanie: DoSprawdzenia;
  readonly odpowiedz: readonly (readonly [number, Ocena])[];
}

const sprawdzanie = kolejkaWatku<UmowaSprawdzenia>(() => new Sprawdzacz(), {
  toSamo: (a, b) => a.widoczne === b.widoczne && a.zlecenie === b.zlecenie && a.kryterium === b.kryterium && a.wskazana === b.wskazana,
  zapamietaj: ({ widoczne }, { wynik }) => {
    for (const [nr, ocena] of wynik) {
      const punkt = widoczne[nr];

      if (punkt) oceny.set(punkt.wariant, ocena);
    }
  },
});

function doSprawdzenia(d: DoUstalenia): DoSprawdzenia {
  const wskazana = d.widoczne.findIndex((p) => klucz(p) === d.wskazany);

  return {
    zlecenie: d.przeglad.zlecenie, widoczne: d.widoczne, kryterium: d.kryterium, wskazana: wskazana === -1 ? null : wskazana,
    znane: d.widoczne.flatMap(({ wariant }, nr) => { const ocena = ocenaWariantu(wariant); return ocena ? [[nr, ocena] as const] : []; }),
  };
}

export interface Wybor {
  /** Ostatni potwierdzony wybór. W trakcie sprawdzania nowego zostaje poprzedni. */
  readonly ustalone: Ustalone | null;
  readonly porazka: PowodPorazki | null;
}

export function useUstalone(d: DoUstalenia | null): Wybor {
  const [ostatnie, zapamietaj] = useState<Ustalone | null>(null);
  const [zapytane] = useState(() => new WeakMap<DoSprawdzenia, DoUstalenia>());

  const pytanie = useMemo(() => {
    if (!d || zeZnanych(d)) return null;
    const p = doSprawdzenia(d);
    zapytane.set(p, d);

    return p;
  }, [d, zapytane]);

  const gotowe = useWynikZWatku(sprawdzanie, pytanie);

  const ustalone = useMemo(() => {
    const zWatku = gotowe && zapytane.get(gotowe.pytanie);

    return (d && zeZnanych(d)) ?? (zWatku ? zeZnanych(zWatku) : null);
  }, [d, gotowe, zapytane]);

  const porazka = d !== null && pytanie !== null && gotowe?.pytanie === pytanie && gotowe.stan === 'nieudane' ? gotowe.powod : null;
  const naEkranie = d === null || porazka ? null : ustalone ?? ostatnie;

  if (naEkranie !== ostatnie) zapamietaj(naEkranie);

  return { ustalone: naEkranie, porazka };
}
