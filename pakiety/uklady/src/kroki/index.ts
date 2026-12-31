/**
 * Przebieg obliczeń dla studenta. Rozdziały są gotowymi krokami w postaci, którą zna ekran obliczeń belki, a przy każdym stoją węzły, pręty
 * i siły do narysowania. Metoda sił i metoda przemieszczeń dołączą tu jako kolejne rozdziały.
 */
import type { Policzony } from '../wyniki.ts';
import { rozdzialMetodyWezlow } from './kratownica.ts';
import { rozdzialCalosci, rozdzialWezlow, rozdzialWyznaczalnosci, type Rozdzial } from './rownowaga.ts';
import { rachunek } from './sily.ts';

export { jestKratownica, type Czesc, type Rozdzial } from './rownowaga.ts';
export { przekrojRittera, type PrzekrojRittera } from './kratownica.ts';
export { rachunek, wypadkoweObciazen, type Dzialanie, type Kawalek, type Rachunek } from './sily.ts';

/** @param mnozniki po jednym na przypadek z dokumentu. Brak = obciążenia tak, jak je położono */
export function krokiUkladu(wynik: Policzony, mnozniki?: readonly number[]): Rozdzial[] {
  const r = rachunek(wynik, mnozniki);
  const wezly = rozdzialMetodyWezlow(r);
  return [rozdzialWyznaczalnosci(wynik), rozdzialCalosci(r), ...(wezly ? [wezly] : []), rozdzialWezlow(r)];
}
