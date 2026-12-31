export interface Ulamek {
  licznik: bigint;
  mianownik: bigint;
}

const nwd = (a: bigint, b: bigint): bigint => (b === 0n ? a : nwd(b, a % b));

const modul = (v: bigint): bigint => (v < 0n ? -v : v);

export function ulamek(licznik: bigint, mianownik: bigint = 1n): Ulamek {
  if (mianownik === 0n) throw new Error('Mianownik ułamka jest zerem.');

  const wspolny = nwd(modul(licznik), modul(mianownik)) * (mianownik < 0n ? -1n : 1n);

  return { licznik: licznik / wspolny, mianownik: mianownik / wspolny };
}

export const ZERO: Ulamek = ulamek(0n);

export const JEDEN: Ulamek = ulamek(1n);

const MIEJSCA_LICZBY = 9;

export function ulamekZLiczby(v: number): Ulamek {
  const skala = 10 ** MIEJSCA_LICZBY;

  return ulamek(BigInt(Math.round(v * skala)), BigInt(skala));
}

export const liczbaZUlamka = ({ licznik, mianownik }: Ulamek): number => Number(licznik) / Number(mianownik);

export const jestZerem = ({ licznik }: Ulamek): boolean => licznik === 0n;

export const suma = (a: Ulamek, b: Ulamek): Ulamek => ulamek(a.licznik * b.mianownik + b.licznik * a.mianownik, a.mianownik * b.mianownik);

export const przeciwny = (a: Ulamek): Ulamek => ({ licznik: -a.licznik, mianownik: a.mianownik });

export const roznica = (a: Ulamek, b: Ulamek): Ulamek => suma(a, przeciwny(b));

export const iloczyn = (a: Ulamek, b: Ulamek): Ulamek => ulamek(a.licznik * b.licznik, a.mianownik * b.mianownik);

export const iloraz = (a: Ulamek, b: Ulamek): Ulamek => ulamek(a.licznik * b.mianownik, a.mianownik * b.licznik);

export const potega = (a: Ulamek, n: number): Ulamek => ({ licznik: a.licznik ** BigInt(n), mianownik: a.mianownik ** BigInt(n) });

export const mniejszy = (a: Ulamek, b: Ulamek): boolean => a.licznik * b.mianownik < b.licznik * a.mianownik;

export const rowny = (a: Ulamek, b: Ulamek): boolean => a.licznik === b.licznik && a.mianownik === b.mianownik;

export function rozwiazDokladnie(A: readonly (readonly Ulamek[])[], prawe: readonly (readonly Ulamek[])[]): Ulamek[][] | null {
  const n = A.length;
  const m = A.map((wiersz, i) => [...wiersz, ...prawe[i]!]);

  for (let k = 0; k < n; k++) {
    const p = m.findIndex((wiersz, i) => i >= k && !jestZerem(wiersz[k]!));

    if (p < 0) return null;

    [m[k], m[p]] = [m[p]!, m[k]!];
    const glowny = m[k]!.map((v) => iloraz(v, m[k]![k]!));
    m[k] = glowny;

    for (let i = 0; i < n; i++) {
      const c = m[i]![k]!;

      if (i !== k && !jestZerem(c)) m[i] = m[i]!.map((v, j) => roznica(v, iloczyn(c, glowny[j]!)));
    }
  }

  return m.map((wiersz) => wiersz.slice(n));
}
