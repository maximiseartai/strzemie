import type { Uwaga } from './reszta.ts';

export type Dlug = ReadonlyMap<string, ReadonlyMap<string, number>>;

export interface Przekroczenie {
  readonly plik: string;
  readonly regula: string;
  readonly jest: number;
  readonly wolno: number;
}

export function zliczUwagi(uwagi: readonly Uwaga[]): Dlug {
  const dlug = new Map<string, Map<string, number>>();

  for (const { plik, regula, wartosc } of uwagi) {
    const reguly = dlug.get(plik) ?? new Map<string, number>();

    reguly.set(regula, (reguly.get(regula) ?? 0) + wartosc);
    dlug.set(plik, reguly);
  }

  return dlug;
}

export function przekroczenia(jest: Dlug, wolno: Dlug): Przekroczenie[] {
  return [...jest].flatMap(([plik, reguly]) =>
    [...reguly].flatMap(([regula, liczba]) => {
      const granica = wolno.get(plik)?.get(regula) ?? 0;

      return liczba > granica ? [{ plik, regula, jest: liczba, wolno: granica }] : [];
    }),
  );
}

export function wczytajDlug(tekst: string): Dlug {
  const surowy: { readonly [plik: string]: { readonly [regula: string]: number } } = JSON.parse(tekst);

  return new Map(
    Object.entries(surowy).map(([plik, reguly]) => {
      for (const [regula, liczba] of Object.entries(reguly)) {
        if (!Number.isInteger(liczba) || liczba < 1) {
          throw new Error(`Dług „${plik}”, „${regula}” nie jest liczbą całkowitą większą od zera.`);
        }
      }

      return [plik, new Map(Object.entries(reguly))];
    }),
  );
}

function poKolei<T>(wpisy: Iterable<readonly [string, T]>): (readonly [string, T])[] {
  return [...wpisy].toSorted(([a], [b]) => (a < b ? -1 : 1));
}

export function zapiszDlug(dlug: Dlug): string {
  const wiersze = poKolei(dlug).map(([plik, reguly]) => `  ${JSON.stringify(plik)}: ${JSON.stringify(Object.fromEntries(poKolei(reguly)))}`);

  return `{\n${wiersze.join(',\n')}\n}\n`;
}
