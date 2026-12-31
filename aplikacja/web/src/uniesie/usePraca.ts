/** Długie obliczenia poza wątkiem ekranu. Podczas przeciągania liczy się zawsze najnowsze zadanie, a pośrednie przepadają. */
import { useMemo } from 'react';
import type { Dobor, Projekt, UgiecieWCzasie } from '@strzemie/silnik';
import { kolejkaWatku, rozgrzejPoBryle, useWynikZWatku } from '../stan/kolejka-watku.ts';
import type { PoliczonaPomylka } from '../pomylka/licz.ts';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
import type { WynikUniesie, ZadanieUniesie } from './licz.ts';

interface Prace {
  uniesie: { zadanie: ZadanieUniesie; wynik: WynikUniesie };
  dobor: { zadanie: Projekt; wynik: Dobor };
  /** null = belki nie da się policzyć. */
  wCzasie: { zadanie: Projekt; wynik: UgiecieWCzasie | null };
  pomylki: { zadanie: Projekt; wynik: PoliczonaPomylka[] };
}
type Rodzaj = keyof Prace;

export type Zlecenie = { [R in Rodzaj]: { rodzaj: R; zadanie: Prace[R]['zadanie'] } }[Rodzaj];
export type Odpowiedz = { [R in Rodzaj]: { rodzaj: R; wynik: Prace[R]['wynik'] } }[Rodzaj];

/** Wynik razem z zadaniem, z którego powstał, żeby liczba nigdy nie stała obok innego pytania. */
export interface Gotowe<R extends Rodzaj> {
  zadanie: Prace[R]['zadanie'];
  wynik: Prace[R]['wynik'] | null;
  nieudane: PowodPorazki | null;
}

export interface UmowaPrac {
  readonly pytanie: Zlecenie;
  readonly odpowiedz: Odpowiedz;
}

type Zlecajace = { readonly [R in Rodzaj]: (zadanie: Prace[R]['zadanie']) => Zlecenie };

const ZLEC: Zlecajace = {
  uniesie: (zadanie) => ({ rodzaj: 'uniesie', zadanie }),
  dobor: (zadanie) => ({ rodzaj: 'dobor', zadanie }),
  wCzasie: (zadanie) => ({ rodzaj: 'wCzasie', zadanie }),
  pomylki: (zadanie) => ({ rodzaj: 'pomylki', zadanie }),
};

const obliczenia = kolejkaWatku<UmowaPrac>(() => new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' }));

rozgrzejPoBryle(obliczenia);

export function usePraca<R extends Rodzaj>(rodzaj: R, zadanie: Prace[R]['zadanie'] | null): Gotowe<R> | null {
  const zlecenie = useMemo(() => (zadanie === null ? null : ZLEC[rodzaj](zadanie)), [rodzaj, zadanie]);
  const gotowe = useWynikZWatku(obliczenia, zlecenie);

  return useMemo(() => gotowe && { zadanie: gotowe.pytanie.zadanie, wynik: (gotowe.wynik?.wynik ?? null), nieudane: gotowe.stan === 'nieudane' ? gotowe.powod : null }, [gotowe]);
}
