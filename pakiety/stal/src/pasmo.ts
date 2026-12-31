export interface MacierzPasmowa {
  n: number;
  pasmo: number;
  a: Float64Array;
}

export const nowaPasmowa = (n: number, pasmo: number): MacierzPasmowa => ({ n, pasmo, a: new Float64Array(n * (pasmo + 1)) });

export function dodajPasmowo({ pasmo, a }: MacierzPasmowa, i: number, j: number, v: number): void {
  if (i >= j) a[i * (pasmo + 1) + (i - j)]! += v;
}

export function kombinacja(K: MacierzPasmowa, Kg: MacierzPasmowa, mnoznik: number, wynik = nowaPasmowa(K.n, K.pasmo)): MacierzPasmowa {
  for (const [i, v] of K.a.entries()) wynik.a[i] = v + mnoznik * Kg.a[i]!;

  return wynik;
}

export function rozlozLDL({ n, pasmo, a }: MacierzPasmowa): number {
  const s = pasmo + 1;
  let ujemne = 0;

  for (let j = 0; j < n; j++) {
    const d = a[j * s]!;

    if (d < 0) ujemne++;
    const ostatni = Math.min(n - 1, j + pasmo);

    for (let i = j + 1; i <= ostatni; i++) {
      const wiersz = a[i * s + (i - j)]!;

      if (wiersz === 0) continue;
      const l = wiersz / d;

      for (let k = j + 1; k <= i; k++) a[i * s + (i - k)]! -= l * a[k * s + (k - j)]!;
    }

    for (let i = j + 1; i <= ostatni; i++) a[i * s + (i - j)]! /= d;
  }

  return ujemne;
}

export function rozwiazLDL({ n, pasmo, a }: MacierzPasmowa, prawa: Float64Array): Float64Array {
  const s = pasmo + 1;
  const x = Float64Array.from(prawa);

  for (let i = 0; i < n; i++) for (let j = Math.max(0, i - pasmo); j < i; j++) x[i]! -= a[i * s + (i - j)]! * x[j]!;

  for (let i = 0; i < n; i++) x[i]! /= a[i * s]!;

  for (let i = n - 1; i >= 0; i--) for (let j = i + 1; j <= Math.min(n - 1, i + pasmo); j++) x[i]! -= a[j * s + (j - i)]! * x[j]!;

  return x;
}
