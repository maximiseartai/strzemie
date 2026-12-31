import type { WielkoscWykresu } from '../stan/widok.ts';
import { REM } from '../ui/rem.ts';

export const WYS_OSI = 24;

/** Tytuł z odstępem od poprzedniego wykresu, tyle samo co w `wykresy.module.css`. */
const NAGLOWEK = 3.25 * REM;

const NAGLOWEK_CIASNO = 2.25 * REM;

const POD_OSIA = REM;

/** Moment czyta się najdokładniej, więc dostaje najwięcej. */
const UDZIAL: Record<WielkoscWykresu, number> = { M: 4, V: 3, N: 2, T: 2, ugiecie: 3 };

const NAJMNIEJ: Record<WielkoscWykresu, number> = { M: 104, V: 80, N: 68, T: 68, ugiecie: 68 };

const NAJMNIEJ_CIASNO: Record<WielkoscWykresu, number> = { M: 96, V: 72, N: 64, T: 64, ugiecie: 64 };

const NAJWIECEJ_M = 256;

export const jestCiasno = (miejsce: number, wielkosci: readonly WielkoscWykresu[]): boolean =>
  miejsce < WYS_OSI + POD_OSIA + wielkosci.reduce((s, w) => s + NAGLOWEK + NAJMNIEJ[w], 0);

/** Dzieli miejsce pod schematem między wykresy, żeby wszystkie było widać bez przewijania. W niskim oknie zostają najmniejsze czytelne. */
export function rozdzielWysokosc(miejsce: number, wielkosci: readonly WielkoscWykresu[]): Record<WielkoscWykresu, number> {
  const ciasno = jestCiasno(miejsce, wielkosci);
  const najmniej = ciasno ? NAJMNIEJ_CIASNO : NAJMNIEJ;
  const wolne = miejsce - WYS_OSI - POD_OSIA - wielkosci.length * (ciasno ? NAGLOWEK_CIASNO : NAGLOWEK);
  const naJednostke = (miejsca: number, lista: readonly WielkoscWykresu[]) => miejsca / Math.max(lista.reduce((s, w) => s + UDZIAL[w], 0), 1);
  const wstepna = naJednostke(wolne, wielkosci);
  const najmniejsze = wielkosci.filter((w) => wstepna * UDZIAL[w] < najmniej[w]);
  const reszta = naJednostke(wolne - najmniejsze.reduce((s, w) => s + najmniej[w], 0), wielkosci.filter((w) => !najmniejsze.includes(w)));
  const jednostka = Math.min(reszta, NAJWIECEJ_M / UDZIAL.M);
  const wysokosc = (w: WielkoscWykresu) => Math.max(Math.floor(jednostka * UDZIAL[w]), najmniej[w]);

  return { M: wysokosc('M'), V: wysokosc('V'), N: wysokosc('N'), T: wysokosc('T'), ugiecie: wysokosc('ugiecie') };
}
