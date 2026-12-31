import { wymagane } from '@strzemie/silnik/wspolne';

export type Macierz = readonly (readonly number[])[];

export const iloczynSkalarny = (a: readonly number[], b: readonly number[]): number => a.reduce((s, v, i) => s + v * wymagane(b[i], 'wyraz wektora'), 0);

export const transponowana = (A: Macierz): number[][] => wymagane(A[0], 'wiersz macierzy').map((_, j) => A.map((wiersz) => wymagane(wiersz[j], 'wyraz macierzy')));

export function iloczynMacierzy(A: Macierz, B: Macierz): number[][] {
  const kolumny = transponowana(B);

  return A.map((wiersz) => kolumny.map((kolumna) => iloczynSkalarny(wiersz, kolumna)));
}

export const wOsiach = (lokalna: Macierz, T: Macierz): number[][] => iloczynMacierzy(transponowana(T), iloczynMacierzy(lokalna, T));

export const wybraneWyrazy = (A: Macierz, numery: readonly number[]): number[][] => {
  const wybrane = new Set(numery);

  return A.flatMap((wiersz, i) => (wybrane.has(i) ? [wiersz.filter((_, j) => wybrane.has(j))] : []));
};

export const macierzRazyWektor = (A: Macierz, v: readonly number[]): number[] => A.map((wiersz) => iloczynSkalarny(wiersz, v));

export function mnozenieRzadkiej(A: Macierz): (v: readonly number[]) => number[] {
  const wiersze = A.map((wiersz) => wiersz.flatMap((wyraz, j) => (wyraz === 0 ? [] : [{ wyraz, j }])));

  return (v) => wiersze.map((wiersz) => wiersz.reduce((s, { wyraz, j }) => s + wyraz * wymagane(v[j], 'wyraz wektora'), 0));
}

export function rozkladSymetryczny(A: Macierz): (prawa: readonly number[]) => number[] {
  const L: number[][] = [];
  const przekatna: number[] = [];

  for (const [i, wiersz] of A.entries()) {
    const nowy: number[] = [];

    for (const [j, wyzszy] of L.entries()) nowy.push((wymagane(wiersz[j], 'wyraz macierzy') - iloczynSkalarny(nowy, wyzszy)) / wymagane(przekatna[j], 'przekątna'));

    const reszta = wymagane(wiersz[i], 'wyraz przekątnej') - iloczynSkalarny(nowy, nowy);

    if (reszta <= 0) throw new Error('Macierz sztywności nie jest dodatnio określona.');
    L.push(nowy);
    przekatna.push(Math.sqrt(reszta));
  }

  const odKonca = L.map((_, i) => L.slice(i + 1).map((wiersz) => wymagane(wiersz[i], 'wyraz rozkładu')).toReversed()).toReversed();

  const wPrzod = (prawa: readonly number[]): number[] => {
    const y: number[] = [];

    for (const [i, wiersz] of L.entries()) y.push((wymagane(prawa[i], 'prawa strona') - iloczynSkalarny(wiersz, y)) / wymagane(przekatna[i], 'przekątna'));

    return y;
  };

  return (prawa) => {
    const y = wPrzod(prawa).toReversed();
    const dzielniki = przekatna.toReversed();
    const x: number[] = [];

    for (const [i, wiersz] of odKonca.entries()) x.push((wymagane(y[i], 'prawa strona') - iloczynSkalarny(wiersz, x)) / wymagane(dzielniki[i], 'przekątna'));

    return x.toReversed();
  };
}

export function odwrotna(A: Macierz): number[][] {
  const rozwiaz = rozkladSymetryczny(A);
  const kolumny = A.map((_, k) => rozwiaz(A.map((_w, i) => Number(i === k))));
  const wiersze = transponowana(kolumny);

  return kolumny.map((kolumna, i) => kolumna.map((v, j) => (v + wymagane(wiersze[i]?.[j], 'wyraz macierzy odwrotnej')) / 2));
}
