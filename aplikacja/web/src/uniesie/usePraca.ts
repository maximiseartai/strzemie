/** Długie obliczenia poza wątkiem ekranu. Podczas przeciągania liczy się zawsze najnowsze zadanie, a pośrednie przepadają. */
import { useMemo } from 'react';
import type { Dobor, Projekt, UgiecieWCzasie } from '@strzemie/silnik';
import { kolejkaWatku, rozgrzejPoBryle, useWynikZWatku } from '../stan/kolejka-watku.ts';
import type { PoliczonaPomylka } from '../pomylka/licz.ts';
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

/** Wynik razem z zadaniem, z którego powstał, żeby liczba nigdy nie stała obok innego pytania. null = obliczenie się nie udało. */
export interface Gotowe<R extends Rodzaj> {
  zadanie: Prace[R]['zadanie'];
  wynik: Prace[R]['wynik'] | null;
}

const obliczenia = kolejkaWatku<Zlecenie, Odpowiedz>(() => new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' }));

rozgrzejPoBryle(obliczenia);

export function usePraca<R extends Rodzaj>(rodzaj: R, zadanie: Prace[R]['zadanie'] | null): Gotowe<R> | null {
  const zlecenie = useMemo(() => (zadanie === null ? null : { rodzaj, zadanie } as Zlecenie), [rodzaj, zadanie]);
  const gotowe = useWynikZWatku(obliczenia, zlecenie);

  return useMemo(() => gotowe && { zadanie: gotowe.pytanie.zadanie as Prace[R]['zadanie'], wynik: (gotowe.wynik?.wynik ?? null) as Prace[R]['wynik'] | null }, [gotowe]);
}
