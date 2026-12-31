export const PROG_SPOWOLNIENIA = 0.1;

export const PIERWSZE_RUNDY = 12;

export const DOKLADANE_RUNDY = 4;

export const NAJWIECEJ_RUND = 100;

const NAJWIEKSZE_RYZYKO_POMYLKI = 1 / 3800;

export type Wyrok = 'w normie' | 'w normie mimo szumu' | 'wolniejszy' | 'za duży szum';

export function mediana(wartosci: readonly number[]): number {
  const rosnaco = wartosci.toSorted((a, b) => a - b);

  const srodek = Math.floor(rosnaco.length / 2);

  return ((rosnaco[srodek] ?? Number.NaN) + (rosnaco[rosnaco.length - 1 - srodek] ?? Number.NaN)) / 2;
}

export function dozwoloneWyjatki(rund: number): number {
  let szansaSerii = 0.5 ** rund;

  let razem = szansaSerii;

  let wyjatkow = -1;

  while (razem <= NAJWIEKSZE_RYZYKO_POMYLKI) {
    wyjatkow += 1;
    szansaSerii *= (rund - wyjatkow) / (wyjatkow + 1);
    razem += szansaSerii;
  }

  return wyjatkow;
}

export function rozstrzygnij(spowolnienia: readonly number[]): Wyrok {
  const wolniejszych = spowolnienia.filter((spowolnienie) => spowolnienie > PROG_SPOWOLNIENIA).length;

  const wyjatkow = dozwoloneWyjatki(spowolnienia.length);

  if (wolniejszych <= wyjatkow) {
    return 'w normie';
  }

  if (spowolnienia.length - wolniejszych <= wyjatkow) {
    return 'wolniejszy';
  }

  return spowolnienia.length >= NAJWIECEJ_RUND && mediana(spowolnienia) < PROG_SPOWOLNIENIA / 2 ? 'w normie mimo szumu' : 'za duży szum';
}
