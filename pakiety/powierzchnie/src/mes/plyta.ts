/**
 * Zginanie płyty. Trójkąt DKMT (I. Katili, 1993): ugięcie i dwa obroty w wierzchołkach, a ścinanie z równowagi momentów na bokach.
 * Przy cienkiej płycie przechodzi w DKT, czyli w teorię Kirchhoffa z tablic, i się nie blokuje. Przy grubszej liczy też ścinanie.
 *
 * Wewnątrz kN i m. Ruchy węzła: 3w = ugięcie w dół, 3w + 1 i 3w + 2 = obroty β_x i β_y. Punkt na głębokości z pod środkiem przesuwa się
 * o z·β, więc w cienkiej płycie β_x = −∂w/∂x, a dodatni moment rozciąga dół. W węzłach podpartej krawędzi obroty są wzdłuż niej i w poprzek.
 */
import type { Siatka } from '../siatka/index.ts';

export const RUCHOW = 3;
export const NA_ELEMENT = 9;

export interface SztywnoscPlyty {
  /** Sztywność na zginanie E·h³/12(1 − ν²), kNm. */
  D: number;
  ni: number;
  /** Sztywność na ścinanie 5/6·G·h, kN/m. `null` = ścinanie płyty nie wygina. */
  S: number | null;
}

/** Punkty całkowania w środkach boków. Dla macierzy tego elementu to całka dokładna. */
const PUNKTY = [[0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]] as const;

interface Trojkat {
  A: number;
  /** Pochodne współrzędnych trójkątnych po x i y. */
  lx: [number, number, number];
  ly: [number, number, number];
  /** Kosinus, sinus i długość każdego boku. */
  C: number[];
  S: number[];
  l: number[];
}

function trojkat({ x, y, trojkaty: t }: Siatka, e: number): Trojkat {
  const [a, b, c] = [t[3 * e]!, t[3 * e + 1]!, t[3 * e + 2]!];
  const [xs, ys] = [[x[a]!, x[b]!, x[c]!], [y[a]!, y[b]!, y[c]!]] as [[number, number, number], [number, number, number]];
  const A2 = (xs[1] - xs[0]) * (ys[2] - ys[0]) - (xs[2] - xs[0]) * (ys[1] - ys[0]);
  const boki = [0, 1, 2].map((k) => { const j = (k + 1) % 3; return [xs[j]! - xs[k]!, ys[j]! - ys[k]!] as const; });
  const l = boki.map(([dx, dy]) => Math.hypot(dx, dy));
  return {
    A: A2 / 2,
    lx: [(ys[1] - ys[2]) / A2, (ys[2] - ys[0]) / A2, (ys[0] - ys[1]) / A2],
    ly: [(xs[2] - xs[1]) / A2, (xs[0] - xs[2]) / A2, (xs[1] - xs[0]) / A2],
    C: boki.map(([dx], k) => dx / l[k]!), S: boki.map(([, dy], k) => dy / l[k]!), l,
  };
}

/** φ boku: jak bardzo ścinanie liczy się obok zginania. */
const fi = ({ D, S }: SztywnoscPlyty, l: number): number => (S === null ? 0 : (12 * D) / (S * l * l));

/** Dodatkowy obrót w środku każdego boku jako wiersz dziewięciu liczb: Δβ = A·u. */
function obrotyBokow({ C, S, l }: Trojkat, sz: SztywnoscPlyty, A: Float64Array): void {
  A.fill(0);
  for (let k = 0; k < 3; k++) {
    const j = (k + 1) % 3;
    const m = -3 / (2 * l[k]! * (1 + fi(sz, l[k]!)));
    A[9 * k + 3 * j] = m;
    A[9 * k + 3 * k] = -m;
    for (const w of [k, j]) {
      A[9 * k + 3 * w + 1] = (m * l[k]! * C[k]!) / 2;
      A[9 * k + 3 * w + 2] = (m * l[k]! * S[k]!) / 2;
    }
  }
}

/** Krzywizny κ_x, κ_y, 2κ_xy w punkcie elementu jako trzy wiersze dziewięciu liczb. */
function krzywizny({ lx, ly, C, S }: Trojkat, A: Float64Array, punkt: readonly [number, number, number], B: Float64Array): void {
  B.fill(0);
  for (let i = 0; i < 3; i++) {
    B[3 * i + 1] = lx[i]!;
    B[9 + 3 * i + 2] = ly[i]!;
    B[18 + 3 * i + 1] = ly[i]!;
    B[18 + 3 * i + 2] = lx[i]!;
  }
  for (let k = 0; k < 3; k++) {
    const j = (k + 1) % 3;
    const [px, py] = [4 * (lx[k]! * punkt[j]! + lx[j]! * punkt[k]!), 4 * (ly[k]! * punkt[j]! + ly[j]! * punkt[k]!)];
    for (let i = 0; i < 9; i++) {
      const a = A[9 * k + i]!;
      B[i]! += px * C[k]! * a;
      B[9 + i]! += py * S[k]! * a;
      B[18 + i]! += (py * C[k]! + px * S[k]!) * a;
    }
  }
}

/** Odkształcenia postaciowe γ_x, γ_y w wierzchołku `i` jako dwa wiersze: z naprężeń stycznych na obu jego bokach. */
function postaciowe({ C, S, l }: Trojkat, sz: SztywnoscPlyty, A: Float64Array, i: number, G: Float64Array): void {
  const [p, q] = [i, (i + 2) % 3];
  const m = C[p]! * S[q]! - C[q]! * S[p]!;
  const [a, b] = [(-2 / 3) * fi(sz, l[p]!), (-2 / 3) * fi(sz, l[q]!)];
  for (let j = 0; j < 9; j++) {
    const [gp, gq] = [a * A[9 * p + j]!, b * A[9 * q + j]!];
    G[j] = (S[q]! * gp - S[p]! * gq) / m;
    G[9 + j] = (C[p]! * gq - C[q]! * gp) / m;
  }
}

/** Numery ruchów każdego elementu, po 9. */
export function ruchyElementow({ trojkaty }: Siatka): Int32Array {
  const r = new Int32Array(3 * trojkaty.length);
  for (let i = 0; i < trojkaty.length; i++) for (let k = 0; k < 3; k++) r[3 * i + k] = 3 * trojkaty[i]! + k;
  return r;
}

/** @param os kąt osi obrotów w każdym węźle, w radianach. 0 = osie x i y */
export function macierzeElementow(s: Siatka, sz: SztywnoscPlyty, os: Float64Array): Float64Array {
  const ile = s.trojkaty.length / 3;
  const wynik = new Float64Array(81 * ile);
  const { D, ni } = sz;
  const [A, B, DB] = [new Float64Array(27), new Float64Array(27), new Float64Array(27)];
  const G = [new Float64Array(18), new Float64Array(18), new Float64Array(18)];
  for (let e = 0; e < ile; e++) {
    const t = trojkat(s, e);
    obrotyBokow(t, sz, A);
    const k = wynik.subarray(81 * e, 81 * e + 81);
    for (const punkt of PUNKTY) {
      krzywizny(t, A, punkt, B);
      const waga = (D * t.A) / 3;
      for (let i = 0; i < 9; i++) {
        DB[i] = waga * (B[i]! + ni * B[9 + i]!);
        DB[9 + i] = waga * (ni * B[i]! + B[9 + i]!);
        DB[18 + i] = (waga * (1 - ni) * B[18 + i]!) / 2;
      }
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) k[9 * i + j]! += B[i]! * DB[j]! + B[9 + i]! * DB[9 + j]! + B[18 + i]! * DB[18 + j]!;
    }
    if (sz.S !== null) {
      for (let i = 0; i < 3; i++) postaciowe(t, sz, A, i, G[i]!);
      // ∫N_a·N_b po trójkącie to A/6 na przekątnej i A/12 poza nią.
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
        const waga = (sz.S * t.A) / (a === b ? 6 : 12);
        for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) k[9 * i + j]! += waga * (G[a]![i]! * G[b]![j]! + G[a]![9 + i]! * G[b]![9 + j]!);
      }
    }
    for (let i = 0; i < 3; i++) {
      const kat = os[s.trojkaty[3 * e + i]!]!;
      if (kat !== 0) obroc(k, 3 * i + 1, Math.cos(kat), Math.sin(kat));
    }
  }
  return wynik;
}

/** Zamienia dwa kolejne ruchy na osie obrócone: β_x = c·β₁ − s·β₂, β_y = s·β₁ + c·β₂. */
function obroc(k: Float64Array, i: number, c: number, s: number): void {
  for (let r = 0; r < 9; r++) { const [a, b] = [k[9 * r + i]!, k[9 * r + i + 1]!]; k[9 * r + i] = c * a + s * b; k[9 * r + i + 1] = c * b - s * a; }
  for (let r = 0; r < 9; r++) { const [a, b] = [k[9 * i + r]!, k[9 * i + 9 + r]!]; k[9 * i + r] = c * a + s * b; k[9 * i + 9 + r] = c * b - s * a; }
}

/** Ruchy z osi krawędzi do osi x i y. */
export function wOsiachPlyty(u: Float64Array, os: Float64Array): Float64Array {
  const v = u.slice();
  for (let w = 0; w < os.length; w++) {
    if (os[w] === 0) continue;
    const [c, s] = [Math.cos(os[w]!), Math.sin(os[w]!)];
    v[3 * w + 1] = c * u[3 * w + 1]! - s * u[3 * w + 2]!;
    v[3 * w + 2] = s * u[3 * w + 1]! + c * u[3 * w + 2]!;
  }
  return v;
}

/** Momenty M_x, M_y, M_xy w środkach boków każdego trójkąta, po dziewięć liczb na trójkąt, kNm/m. @param u ruchy w osiach x i y */
export function momentyElementow(s: Siatka, sz: SztywnoscPlyty, u: Float64Array): Float64Array {
  const ile = s.trojkaty.length / 3;
  const M = new Float64Array(9 * ile);
  const { D, ni } = sz;
  const [A, B] = [new Float64Array(27), new Float64Array(27)];
  for (let e = 0; e < ile; e++) {
    const t = trojkat(s, e);
    obrotyBokow(t, sz, A);
    PUNKTY.forEach((punkt, p) => {
      krzywizny(t, A, punkt, B);
      let [kx, ky, kxy] = [0, 0, 0];
      for (let i = 0; i < 9; i++) {
        const v = u[3 * s.trojkaty[3 * e + ((i / 3) | 0)]! + (i % 3)]!;
        kx += B[i]! * v; ky += B[9 + i]! * v; kxy += B[18 + i]! * v;
      }
      M[9 * e + 3 * p] = D * (kx + ni * ky);
      M[9 * e + 3 * p + 1] = D * (ky + ni * kx);
      M[9 * e + 3 * p + 2] = (D * (1 - ni) * kxy) / 2;
    });
  }
  return M;
}
