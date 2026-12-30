/**
 * Belka jest w przegubie przecięta, więc pręt, który go mija, też. Program dzieli go sam, w jednym miejscu, i z tego podziału korzystają
 * nośności, zakotwienie, wykaz stali, rysunek i bryła. Nikt nie musi więc wpisywać osobnych prętów po obu stronach.
 */
import type { Projekt } from '../schemat.ts';

/**
 * Co trzyma pręt na jego końcu.
 * `wBelce`: sam beton, więc siła narasta dopiero na długości zakotwienia.
 * `koniecBelki`: pręt wchodzi w podporę, a długość sprawdza warunek tej podpory.
 * `przegub`: pręt jest zagięty w głąb belki, a długość sprawdza `zakotwieniePrzyPrzegubie`.
 * `polaczenie`: łyżwa albo teleskop przekazują moment, więc biorą od pręta całą siłę. Samego połączenia program nie sprawdza.
 */
export type Zakonczenie = 'wBelce' | 'koniecBelki' | 'przegub' | 'polaczenie';

export interface KawalekPreta {
  /** m. */
  od: number;
  do: number;
  lewy: Zakonczenie;
  prawy: Zakonczenie;
}

/** Pręt, któremu do osi przegubu brakuje tyle albo mniej, kończy się przy nim: resztę zajmują otulina i szczelina, m. */
const PRZY_PRZEGUBIE = 0.1;

export function kawalkiPreta({ dlugosc, przeguby = [] }: Projekt['belka'], { odX, doX }: { odX: number; doX: number }): KawalekPreta[] {
  const gotowe: KawalekPreta[] = [];
  let reszta: KawalekPreta = { od: odX, do: doX, lewy: odX <= 0 ? 'koniecBelki' : 'wBelce', prawy: doX >= dlugosc ? 'koniecBelki' : 'wBelce' };
  for (const { x, zwalnia } of [...przeguby].sort((a, b) => a.x - b.x)) {
    const rodzaj = zwalnia.obrot ? 'przegub' : 'polaczenie';
    const [poLewej, poPrawej] = [x - reszta.od > PRZY_PRZEGUBIE, reszta.do - x > PRZY_PRZEGUBIE];
    if (poLewej && reszta.do >= x - PRZY_PRZEGUBIE) {
      const lewa: KawalekPreta = { ...reszta, do: x, prawy: rodzaj };
      if (!poPrawej) return [...gotowe, lewa];
      gotowe.push(lewa);
      reszta = { ...reszta, od: x, lewy: rodzaj };
    } else if (poPrawej && reszta.od <= x + PRZY_PRZEGUBIE) reszta = { ...reszta, od: x, lewy: rodzaj };
  }
  return [...gotowe, reszta];
}

/** Kawałki, które są w miejscu `x`. W samym przegubie spotykają się dwa. */
export const kawalkiW = (kawalki: readonly KawalekPreta[], x: number): readonly KawalekPreta[] =>
  (kawalki.length === 1 ? kawalki : kawalki.filter((k) => x >= k.od - 1e-6 && x <= k.do + 1e-6));

/** Czy pręt sięga co najmniej `potrzeba` metrów poza miejsce `x` w obie strony albo dochodzi tam do końca, który sprawdza osobny warunek. */
export const siegaPoza = (kawalki: readonly KawalekPreta[], x: number, potrzeba: number): boolean =>
  kawalkiW(kawalki, x).every((k) => (k.lewy !== 'wBelce' || x - k.od >= potrzeba) && (k.prawy !== 'wBelce' || k.do - x >= potrzeba));
