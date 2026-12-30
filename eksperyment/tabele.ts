/** Zapis liczb i tabel wspólny dla obu eksperymentów opisanych w RAPORT.md. */
import { OPIS_WIELKOSCI, type IdZbioru, type Ocena, type Wersja, type Wielkosc, type WierszOceny } from '@strzemie/zestaw';
import { przerwij } from './wspolne.ts';

/** Najlepszy wzór z książki dla każdej wielkości, wybrany w planie, przed testem. */
export const KSIAZKA: Record<Wielkosc, string> = {
  m_rd_knm: 'zginanie-blok', v_rd_kn: 'scinanie-min', t_rd_knm: 'skrecanie-min', w_k_mm: 'rysa-06', f_mm: 'ugiecie-zeta',
};

export const pl = (v: number, miejsca: number): string => v.toFixed(miejsca).replace('.', ',').replace(/^-/, '−');
export const nazwa = (w: Wielkosc): string => OPIS_WIELKOSCI[w].nazwa;
/** @param liczbowe numery kolumn z liczbami, domyślnie wszystkie poza pierwszą */
export const tabela = (naglowek: readonly string[], wiersze: readonly (readonly string[])[], liczbowe = naglowek.map((_, i) => i).slice(1)): string =>
  [naglowek, naglowek.map((_, i) => (liczbowe.includes(i) ? '---:' : '---')), ...wiersze].map((w) => `| ${w.join(' | ')} |`).join('\n');

/** Porównujemy liczby takie, jakie stoją w tabeli, więc różnica mniejsza niż ostatnia cyfra to remis. */
export interface Miara {
  wartosc: (w: WierszOceny) => number;
  zapis: (v: number) => string;
}
const doMiejsc = (v: number, miejsca: number): number => Number(v.toFixed(miejsca));
export const MIARY = {
  srednia: { wartosc: (w) => doMiejsc(w.miary.mape, 2), zapis: (v) => pl(v, 2) },
  p95: { wartosc: (w) => doMiejsc(w.miary.p95, 2), zapis: (v) => pl(v, 2) },
  /** Najgorsza belka po niebezpiecznej stronie. Zero = żadna nie jest niebezpieczna. */
  najgorsza: { wartosc: (w) => doMiejsc(Math.abs(w.miary.najgorszy?.odchylka ?? 0), 1), zapis: (v) => (v === 0 ? 'brak' : pl(v, 1)) },
} satisfies Record<string, Miara>;

export type CzytajWiersz = (zbior: IdZbioru, metoda: string, wielkosc: Wielkosc, wersja?: Wersja) => WierszOceny;
export const wierszeOceny = (ocena: Ocena): CzytajWiersz => (zbior, metoda, wielkosc, wersja = 'srodkowa') =>
  ocena.wiersze.find((w) => w.zbior === zbior && w.metoda === metoda && w.wielkosc === wielkosc && w.wersja === wersja) ?? przerwij(`Ocena nie ma wiersza ${zbior} ${metoda} ${wielkosc}.`);
/** Czy metoda spełnia wszystkie progi zbioru, w obu wersjach. */
export const spelniaWszystkie = (wiersz: CzytajWiersz, zbior: IdZbioru, metoda: string, wielkosc: Wielkosc): boolean =>
  (['srodkowa', 'bezpieczna'] as const).every((wersja) => wiersz(zbior, metoda, wielkosc, wersja).spelnia !== false);
