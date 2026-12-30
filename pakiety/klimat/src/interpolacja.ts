/** Punkty tablicy normy, rosnąco po argumencie. */
export type Wiersze = readonly (readonly [x: number, wartosc: number])[];

/** Prosta między sąsiednimi wierszami tablicy, a poza nią wartość skrajna. */
export function zTablicy(x: number, wiersze: Wiersze): number {
  const i = wiersze.findIndex(([w]) => x <= w);
  if (i === 0) return wiersze[0]![1];
  if (i < 0) return wiersze.at(-1)![1];
  const [[x1, y1], [x2, y2]] = [wiersze[i - 1]!, wiersze[i]!];
  return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
}

/** Ta sama wartość rozpisana: gdy trzeba interpolować, z obu sąsiednich wierszy. */
export function rozpisz(x: number, wiersze: Wiersze, liczba: (v: number) => string): string {
  const i = wiersze.findIndex(([w]) => x <= w);
  if (i <= 0 || wiersze[i]![0] === x || wiersze[i - 1]![1] === wiersze[i]![1]) return liczba(zTablicy(x, wiersze));
  const [[x1, y1], [x2, y2]] = [wiersze[i - 1]!, wiersze[i]!];
  const roznica = y2 - y1;
  return String.raw`${liczba(y1)} ${roznica < 0 ? '-' : '+'} ${liczba(Math.abs(roznica))} \cdot \frac{${liczba(x)} - ${liczba(x1)}}{${liczba(x2)} - ${liczba(x1)}}`;
}
