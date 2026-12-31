import type { TabelaKonstrukcji } from '@strzemie/edycja/tabele-ramy';
import { doArkusza, wierszeDoSchowka } from '../wykresy/schowek.ts';

export * from '@strzemie/edycja/tabele-ramy';

export const tabeleDoSchowka = (tabele: readonly TabelaKonstrukcji[]): string => tabele.map(({ nazwa, skad, pierwsza, druga, kolumny, wiersze }) => wierszeDoSchowka([
  [skad ? `${nazwa}, ${skad}` : nazwa],
  [pierwsza, ...(druga ? [druga] : []), ...kolumny.map((k) => `${k.naglowek} [${k.jednostka}]`)],
  ...wiersze.map((w) => [w.nazwa, ...(druga ? [w.miejsce] : []), ...w.wartosci.map((v, i) => doArkusza(v, kolumny[i]!.format))]),
])).join('\n\n');
