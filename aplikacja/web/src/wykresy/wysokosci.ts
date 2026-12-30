import type { WielkoscWykresu } from '../stan/widok.ts';
import { REM } from '../ui/rem.ts';

export const WYS_OSI = 24;
/** Tytuł z odstępem od poprzedniego wykresu, tyle samo co w `wykresy.module.css`. */
const NAGLOWEK = 3 * REM;
const POD_OSIA = REM;

/** Moment czyta się najdokładniej, więc dostaje najwięcej. */
const UDZIAL: Record<WielkoscWykresu, number> = { M: 4, V: 3, N: 2, T: 2, ugiecie: 3 };
const NAJMNIEJ: Record<WielkoscWykresu, number> = { M: 112, V: 88, N: 72, T: 72, ugiecie: 72 };
const NAJWIECEJ_M = 256;

/** Dzieli miejsce pod schematem między wykresy, żeby wszystkie było widać bez przewijania. W niskim oknie zostają najmniejsze czytelne. */
export function rozdzielWysokosc(miejsce: number, wielkosci: readonly WielkoscWykresu[]): Record<WielkoscWykresu, number> {
  const wolne = miejsce - WYS_OSI - POD_OSIA - wielkosci.length * NAGLOWEK;
  const suma = wielkosci.reduce((s, w) => s + UDZIAL[w], 0);
  const jednostka = Math.min(wolne / suma, NAJWIECEJ_M / UDZIAL.M);
  const wysokosc = (w: WielkoscWykresu) => Math.max(Math.floor(jednostka * UDZIAL[w]), NAJMNIEJ[w]);
  return { M: wysokosc('M'), V: wysokosc('V'), N: wysokosc('N'), T: wysokosc('T'), ugiecie: wysokosc('ugiecie') };
}
