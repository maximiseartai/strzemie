/** Największa wartość c·x przy A·x ≤ b, z x dowolnego znaku i b ≥ 0. Małe, gęste zadania: kilkanaście niewiadomych i do kilkuset warunków. */
export interface WynikSimpleksu {
  x: number[];
  wartosc: number;
  /** Mnożniki warunków. W nośności granicznej to obroty przegubów plastycznych, a w sumie z b dają tę samą wartość. */
  mnozniki: number[];
}

const ZERO = 1e-11;

/** null = wartość rośnie bez końca. */
export function maksymalizuj(c: readonly number[], A: readonly (readonly number[])[], b: readonly number[]): WynikSimpleksu | null {
  const [n, m] = [c.length, A.length];
  // Każda niewiadoma dowolnego znaku to różnica dwóch nieujemnych.
  const N = 2 * n + m;
  const T = A.map((w, i) => Float64Array.from({ length: N + 1 }, (_, j) => (j < n ? w[j]! : j < 2 * n ? -w[j - n]! : j < N ? Number(j - 2 * n === i) : b[i]!)));
  const cel = Float64Array.from({ length: N + 1 }, (_, j) => (j < n ? -c[j]! : j < 2 * n ? c[j - n]! : 0));
  const baza = A.map((_, i) => 2 * n + i);
  for (let krok = 0; krok < 5000; krok++) {
    // Najpierw kolumna o największym zysku, a po wielu krokach pierwsza z brzegu: reguła Blanda nie wpada w pętlę.
    let k = -1;
    for (let j = 0; j < N; j++) if (cel[j]! < -ZERO && (k < 0 || (krok < 400 && cel[j]! < cel[k]!))) k = j;
    if (k < 0) {
      const y = new Float64Array(N);
      baza.forEach((j, i) => { y[j] = T[i]![N]!; });
      return { x: c.map((_, j) => y[j]! - y[n + j]!), wartosc: cel[N]!, mnozniki: A.map((_, i) => cel[2 * n + i]!) };
    }
    let r = -1;
    for (let i = 0; i < m; i++) {
      if (T[i]![k]! <= ZERO) continue;
      const roznica = r < 0 ? -1 : T[i]![N]! / T[i]![k]! - T[r]![N]! / T[r]![k]!;
      if (roznica < -ZERO || (Math.abs(roznica) <= ZERO && baza[i]! < baza[r]!)) r = i;
    }
    if (r < 0) return null;
    const p = T[r]![k]!;
    for (let j = 0; j <= N; j++) T[r]![j]! /= p;
    for (const w of [...T.filter((_, i) => i !== r), cel]) {
      const q = w[k]!;
      if (q !== 0) for (let j = 0; j <= N; j++) w[j]! -= q * T[r]![j]!;
    }
    baza[r] = k;
  }
  return null;
}
