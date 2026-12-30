/**
 * Płaski stan naprężenia. Trójkąt z węzłami także w środkach boków: naprężenie zmienia się w nim liniowo, więc zginanie w płaszczyźnie
 * liczy dokładnie i się nie blokuje. Bok na kole jest krzywy.
 *
 * Wewnątrz kN i m, naprężenia w kN/m². Ruchy węzła: 2w = x, 2w + 1 = y.
 */
import type { Bok, Siatka } from '../siatka/index.ts';

export const RUCHOW = 2;
export const NA_ELEMENT = 12;

/** Punkty całkowania: współrzędne trójkątne i waga. Trzy wystarczą dla boków prostych, siedem bierzemy przy krzywych. */
const PROSTE = [[0.5, 0.5, 0, 1 / 3], [0, 0.5, 0.5, 1 / 3], [0.5, 0, 0.5, 1 / 3]] as const;
const [a7, b7] = [0.470142064105115, 0.101286507323456];
const [wa, wb] = [0.132394152788506, 0.125939180544827];
const KRZYWE = [
  [1 / 3, 1 / 3, 1 / 3, 0.225],
  [1 - 2 * a7, a7, a7, wa], [a7, 1 - 2 * a7, a7, wa], [a7, a7, 1 - 2 * a7, wa],
  [1 - 2 * b7, b7, b7, wb], [b7, 1 - 2 * b7, b7, wb], [b7, b7, 1 - 2 * b7, wb],
] as const;
/** Trzy wierzchołki i trzy środki boków. */
const WEZLY = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]] as const;

const ksztalt = (l1: number, l2: number, l3: number) => [l1 * (2 * l1 - 1), l2 * (2 * l2 - 1), l3 * (2 * l3 - 1), 4 * l1 * l2, 4 * l2 * l3, 4 * l3 * l1];
/** Pochodne po l1 i l2, gdy l3 = 1 − l1 − l2. */
const pochodne = (l1: number, l2: number, l3: number) => [
  [4 * l1 - 1, 0, 1 - 4 * l3, 4 * l2, -4 * l2, 4 * (l3 - l1)],
  [0, 4 * l2 - 1, 1 - 4 * l3, 4 * l1, 4 * (l3 - l2), -4 * l1],
] as const;
const przygotuj = (punkty: readonly (readonly [number, number, number, number?])[]) => punkty.map(([l1, l2, l3, w = 0]) => ({ w, N: ksztalt(l1, l2, l3), d: pochodne(l1, l2, l3) }));
const [W_PROSTYM, W_KRZYWYM, W_WEZLACH] = [przygotuj(PROSTE), przygotuj(KRZYWE), przygotuj(WEZLY)];

/** E·t i ν płaskiego stanu naprężenia. Dla naprężeń t = 1. */
export interface Sprezystosc { E: number; ni: number; t: number }

/** Numery węzłów trójkąta t: wierzchołki, potem środki boków. */
const wezly = ({ trojkaty, srodki }: Siatka, e: number, w: Int32Array): void => { for (let i = 0; i < 3; i++) { w[i] = trojkaty[3 * e + i]!; w[3 + i] = srodki[3 * e + i]!; } };

const jestKrzywy = ({ x, y }: Siatka, w: Int32Array): boolean => {
  for (let i = 0; i < 3; i++) {
    const [a, b, m] = [w[i]!, w[(i + 1) % 3]!, w[3 + i]!];
    if (Math.abs(x[a]! + x[b]! - 2 * x[m]!) + Math.abs(y[a]! + y[b]! - 2 * y[m]!) > 1e-9) return true;
  }
  return false;
};

/** Pochodne funkcji kształtu po x i y w punkcie. Oddaje wyznacznik, czyli dwa pola trójkąta. */
function poXY({ x, y }: Siatka, w: Int32Array, d: readonly [readonly number[], readonly number[]], bx: Float64Array, by: Float64Array): number {
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  const [d1, d2] = d;
  for (let i = 0; i < 6; i++) {
    const [px, py] = [x[w[i]!]!, y[w[i]!]!];
    x1 += d1[i]! * px; x2 += d2[i]! * px; y1 += d1[i]! * py; y2 += d2[i]! * py;
  }
  const J = x1 * y2 - x2 * y1;
  for (let i = 0; i < 6; i++) {
    bx[i] = (y2 * d1[i]! - y1 * d2[i]!) / J;
    by[i] = (x1 * d2[i]! - x2 * d1[i]!) / J;
  }
  return J;
}

/** Numery ruchów każdego elementu, po 12. */
export function ruchyElementow(s: Siatka): Int32Array {
  const ile = s.trojkaty.length / 3;
  const r = new Int32Array(NA_ELEMENT * ile);
  const w = new Int32Array(6);
  for (let e = 0; e < ile; e++) {
    wezly(s, e, w);
    for (let i = 0; i < 6; i++) { r[NA_ELEMENT * e + 2 * i] = 2 * w[i]!; r[NA_ELEMENT * e + 2 * i + 1] = 2 * w[i]! + 1; }
  }
  return r;
}

/** Macierze wszystkich trójkątów jedna za drugą, kN/m. */
export function macierzeElementow(s: Siatka, { E, ni, t }: Sprezystosc): Float64Array {
  const ile = s.trojkaty.length / 3;
  const k = new Float64Array(NA_ELEMENT * NA_ELEMENT * ile);
  const c = (E * t) / (1 - ni * ni);
  const [d1, d2, d3] = [c, c * ni, (c * (1 - ni)) / 2];
  const w = new Int32Array(6);
  const [bx, by] = [new Float64Array(6), new Float64Array(6)];
  for (let e = 0; e < ile; e++) {
    wezly(s, e, w);
    const a = e * NA_ELEMENT * NA_ELEMENT;
    for (const p of jestKrzywy(s, w) ? W_KRZYWYM : W_PROSTYM) {
      const waga = (poXY(s, w, p.d, bx, by) * p.w) / 2;
      const [q1, q2, q3] = [d1 * waga, d2 * waga, d3 * waga];
      for (let i = 0; i < 6; i++) {
        const [xi, yi] = [bx[i]!, by[i]!];
        const wiersz = a + 2 * i * NA_ELEMENT;
        for (let j = 0; j < 6; j++) {
          const [xj, yj] = [bx[j]!, by[j]!];
          k[wiersz + 2 * j]! += q1 * xi * xj + q3 * yi * yj;
          k[wiersz + 2 * j + 1]! += q2 * xi * yj + q3 * yi * xj;
          k[wiersz + NA_ELEMENT + 2 * j]! += q2 * yi * xj + q3 * xi * yj;
          k[wiersz + NA_ELEMENT + 2 * j + 1]! += q1 * yi * yj + q3 * xi * xj;
        }
      }
    }
  }
  return k;
}

/** Dodaje do `f` ciężar objętościowy, kN na m² ściany, w kierunku −y. */
export function dodajCiezar(s: Siatka, naMetrKwadratowy: number, f: Float64Array): void {
  const w = new Int32Array(6);
  const [bx, by] = [new Float64Array(6), new Float64Array(6)];
  for (let e = 0; e < s.trojkaty.length / 3; e++) {
    wezly(s, e, w);
    for (const p of jestKrzywy(s, w) ? W_KRZYWYM : W_PROSTYM) {
      const waga = (poXY(s, w, p.d, bx, by) * p.w) / 2;
      for (let i = 0; i < 6; i++) f[2 * w[i]! + 1]! -= naMetrKwadratowy * waga * p.N[i]!;
    }
  }
}

const G3 = [[(1 - Math.sqrt(0.6)) / 2, 5 / 18], [0.5, 8 / 18], [(1 + Math.sqrt(0.6)) / 2, 5 / 18]] as const;

/** Całkuje po bokach: woła `f` z węzłem boku i wagą N·ds, w każdym punkcie `u` krawędzi (m od jej początku). */
export function calkujPoBokach(boki: readonly Bok[], f: (wezel: number, waga: number, u: number) => void): void {
  for (const b of boki) {
    const l = b.do - b.od;
    for (const [t, w] of G3) {
      const u = b.od + t * l;
      f(b.a, (1 - t) * (1 - 2 * t) * w * l, u);
      f(b.srodek, 4 * t * (1 - t) * w * l, u);
      f(b.b, t * (2 * t - 1) * w * l, u);
    }
  }
}

/** Naprężenia σ_x, σ_y, τ_xy w każdym węźle, kN/m²: średnia z trójkątów, które się w nim stykają, ważona polem. */
export function naprezenia(s: Siatka, { E, ni }: Sprezystosc, u: Float64Array): Float64Array {
  const n = s.x.length;
  const wynik = new Float64Array(3 * n);
  const wagi = new Float64Array(n);
  const c = E / (1 - ni * ni);
  const w = new Int32Array(6);
  const [bx, by] = [new Float64Array(6), new Float64Array(6)];
  for (let e = 0; e < s.trojkaty.length / 3; e++) {
    wezly(s, e, w);
    for (let q = 0; q < 6; q++) {
      const J = poXY(s, w, W_WEZLACH[q]!.d, bx, by);
      let [ex, ey, g] = [0, 0, 0];
      for (let i = 0; i < 6; i++) {
        const [ux, uy] = [u[2 * w[i]!]!, u[2 * w[i]! + 1]!];
        ex += bx[i]! * ux;
        ey += by[i]! * uy;
        g += by[i]! * ux + bx[i]! * uy;
      }
      const v = w[q]!;
      wynik[3 * v]! += J * c * (ex + ni * ey);
      wynik[3 * v + 1]! += J * c * (ey + ni * ex);
      wynik[3 * v + 2]! += (J * c * (1 - ni) * g) / 2;
      wagi[v]! += J;
    }
  }
  for (let v = 0; v < n; v++) for (let k = 3 * v; k < 3 * v + 3; k++) wynik[k]! /= wagi[v]!;
  return wynik;
}
