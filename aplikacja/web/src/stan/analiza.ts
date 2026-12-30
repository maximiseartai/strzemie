/** Dostęp widoków do wyników. Wynik zależy tylko od projektu, więc pamiętamy go po referencji projektu. */
import { useMemo } from 'react';
import { analizuj, przekrojW, sladObliczen, type Krok, type Projekt, type StanPrzekroju, type WynikAnalizy } from '@strzemie/silnik';
import { maBok, type Rzut } from './kierunki.ts';
import { useProjekt } from './projekt.ts';
import { useWidok } from './widok.ts';

const pamiec = new WeakMap<Projekt, WynikAnalizy>();

export function analizaProjektu(projekt: Projekt): WynikAnalizy {
  let wynik = pamiec.get(projekt);
  if (!wynik) {
    wynik = analizuj(projekt);
    pamiec.set(projekt, wynik);
  }
  return wynik;
}

export const useAnaliza = (): WynikAnalizy => analizaProjektu(useProjekt((s) => s.projekt));

/** Czy belka zgina się też w bok. Tylko wtedy jest z czego wybierać. */
export const useDwaKierunki = (): boolean => {
  const wynik = useAnaliza();
  return wynik.ok && maBok(wynik.analiza);
};

/** Strona, z której patrzą schemat i wykresy. Zwykłą belkę widać tylko z boku. */
export function useRzut(): Rzut {
  const rzut = useWidok((s) => s.rzut);
  return useDwaKierunki() ? rzut : 'boku';
}

/** Miejsce pokazywane w przekroju: wskazane, a gdy nic nie wskazano, przypięte lub miarodajne. */
export function useXPrzekroju(): number {
  const wynik = useAnaliza();
  const wskazane = useWidok((s) => s.x ?? s.xPrzypiety);
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  return Math.min(wskazane ?? (wynik.ok ? wynik.analiza.zapas.x : L / 2), L);
}

export function usePrzekroj(): StanPrzekroju | null {
  const wynik = useAnaliza();
  const x = useXPrzekroju();
  const stan = useWidok((s) => s.stan);
  return useMemo(() => (wynik.ok ? przekrojW(wynik, stan, x) : null), [wynik, stan, x]);
}

export function useSlad(idSprawdzenia: string): Krok[] {
  const wynik = useAnaliza();
  return useMemo(() => (wynik.ok ? sladObliczen(wynik, idSprawdzenia) : []), [wynik, idSprawdzenia]);
}
