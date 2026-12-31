/** Dostęp widoków do wyników. Wynik zależy tylko od projektu, więc pamiętamy go po referencji projektu. */
import { useMemo } from 'react';
import { analizuj, przekrojW, sladObliczen, sladPlyty, zapasBelki, type Krok, type Projekt, type StanPrzekroju, type WynikAnalizy, type WynikPlyty, type Zapas } from '@strzemie/silnik';
import { maBok, type Rzut } from '@strzemie/edycja/kierunki';
import { useProjekt } from './projekt.ts';
import { useUklad } from './uklad.ts';
import { useWidok } from './widok.ts';

type Policzona = Extract<WynikAnalizy, { ok: true }>;
/** Płyta ze stropu ma wynik w tym samym kształcie co belka, a do tego własne warunki i ich kroki. */
export const jestPlyta = (w: Policzona): w is Extract<WynikPlyty, { ok: true }> => 'plyta' in w;

const pamiec = new WeakMap<Projekt, WynikAnalizy>();
const zapasy = new WeakMap<Policzona, Zapas>();

/** Belka, która jest prętem ramy, bierze siły z ramy. */
export function analizaProjektu(projekt: Projekt): WynikAnalizy {
  let wynik = pamiec.get(projekt);
  if (!wynik) {
    const { pret } = useUklad.getState();
    if (pret) {
      const sily = pret.analizuj ? null : pret.sily(projekt);
      wynik = pret.popraw(pret.analizuj?.(projekt) ?? analizuj(projekt, undefined, sily ?? undefined, sily ? pret.pokazany?.(sily) : undefined));
    } else wynik = analizuj(projekt);
    pamiec.set(projekt, wynik);
  }
  return wynik;
}

/** Zapas policzony na mocniej obciążonej belce. Kosztuje drugie sprawdzenie nośności, więc pamiętamy go razem z analizą. */
export function dokladnyZapas(wynik: Policzona): Zapas {
  let zapas = zapasy.get(wynik);
  if (!zapas) zapasy.set(wynik, (zapas = zapasBelki(wynik)));
  return zapas;
}

/** W trakcie przeciągania wystarcza zapas z analizy. Dokładny liczy się po puszczeniu. */
export const useZapas = (wynik: Policzona): Zapas => (useProjekt((s) => s.gest !== null) ? wynik.analiza.zapas : dokladnyZapas(wynik));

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
  return useMemo(() => (wynik.ok ? (jestPlyta(wynik) ? sladPlyty(wynik, idSprawdzenia) : sladObliczen(wynik, idSprawdzenia)) : []), [wynik, idSprawdzenia]);
}
