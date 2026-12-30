/**
 * Momenty w wierzchołkach z momentów w trójkątach. Każdy trójkąt ma własne pole i na styku się różnią. W środku płyty dopasowujemy do trójkątów
 * wokół wierzchołka płaszczyznę (Zienkiewicz i Zhu), co podnosi dokładność o prawie rząd. Na brzegu zostaje średnia, bo płaszczyzna ścinałaby
 * szczyt nad utwierdzeniem, a z warunków brzegowych wiadomo, że w poprzek krawędzi, która się obraca, moment jest zerem.
 */
import type { Siatka } from '../siatka/index.ts';

/** `utwierdzona` = czy w tym miejscu krawędzi, m od początku, płyta nie może się obrócić. */
export interface StanKrawedzi { utwierdzona: (s: number) => boolean }

const WKLESLE = 1.2 * Math.PI;

/** @param M z `momentyElementow` */
export function momentyWWezlach({ x, y, wierzcholki: n, trojkaty, brzeg, krawedzie, linie }: Siatka, M: Float64Array, stany: readonly StanKrawedzi[]): Float64Array {
  const wynik = new Float64Array(3 * n);
  const naBrzegu = new Uint8Array(n);
  // Nad ścianą wewnątrz płyty wykres momentu się załamuje, więc płaszczyzna ścięłaby szczyt także tam.
  for (const boki of [...brzeg, ...linie.values()]) for (const b of boki) naBrzegu[b.a] = naBrzegu[b.b] = 1;
  const wagi = new Float64Array(n);
  /** Ile betonu jest wokół punktu brzegu, radiany. */
  const kat = new Float64Array(n);
  // Sześć sum geometrii i po trzy sumy każdego momentu na wierzchołek.
  const G = new Float64Array(6 * n);
  const P = new Float64Array(9 * n);
  for (let e = 0; e < trojkaty.length / 3; e++) {
    const [a, b, c] = [trojkaty[3 * e]!, trojkaty[3 * e + 1]!, trojkaty[3 * e + 2]!];
    const A = (x[b]! - x[a]!) * (y[c]! - y[a]!) - (x[c]! - x[a]!) * (y[b]! - y[a]!);
    const t = [a, b, c];
    for (let i = 0; i < 3; i++) {
      const v = t[i]!;
      if (naBrzegu[v]) {
        wagi[v]! += A;
        const [k, l] = [t[(i + 1) % 3]!, t[(i + 2) % 3]!];
        kat[v]! += Math.atan2(A, (x[k]! - x[v]!) * (x[l]! - x[v]!) + (y[k]! - y[v]!) * (y[l]! - y[v]!));
        // Wartość w wierzchołku z pola liniowego podanego w środkach boków.
        for (let q = 0; q < 3; q++) wynik[3 * v + q]! += A * (M[9 * e + 3 * i + q]! + M[9 * e + 3 * ((i + 2) % 3) + q]! - M[9 * e + 3 * ((i + 1) % 3) + q]!);
        continue;
      }
      for (let p = 0; p < 3; p++) {
        const [k, l] = [t[p]!, t[(p + 1) % 3]!];
        const [dx, dy] = [(x[k]! + x[l]!) / 2 - x[v]!, (y[k]! + y[l]!) / 2 - y[v]!];
        G[6 * v]! += 1; G[6 * v + 1]! += dx; G[6 * v + 2]! += dy;
        G[6 * v + 3]! += dx * dx; G[6 * v + 4]! += dx * dy; G[6 * v + 5]! += dy * dy;
        for (let q = 0; q < 3; q++) {
          const m = M[9 * e + 3 * p + q]!;
          P[9 * v + 3 * q]! += m; P[9 * v + 3 * q + 1]! += m * dx; P[9 * v + 3 * q + 2]! += m * dy;
        }
      }
    }
  }
  for (let v = 0; v < n; v++) {
    if (naBrzegu[v]) { for (let q = 3 * v; q < 3 * v + 3; q++) wynik[q]! /= wagi[v]!; continue; }
    const [a, b, c, d, e, f] = [G[6 * v]!, G[6 * v + 1]!, G[6 * v + 2]!, G[6 * v + 3]!, G[6 * v + 4]!, G[6 * v + 5]!];
    const [k1, k2, k3] = [d * f - e * e, e * c - b * f, b * e - d * c];
    const det = a * k1 + b * k2 + c * k3;
    for (let q = 0; q < 3; q++) wynik[3 * v + q] = (k1 * P[9 * v + 3 * q]! + k2 * P[9 * v + 3 * q + 1]! + k3 * P[9 * v + 3 * q + 2]!) / det;
  }
  brzeg.forEach((boki, i) => {
    const kolo = krawedzie[i]!.kolo;
    for (const b of boki) for (const [v, s] of [[b.a, b.od], [b.b, b.do]] as const) {
      // We wklęsłym narożu moment rośnie bez ograniczeń w obu kierunkach, więc nie ma czego zerować.
      if (stany[i]!.utwierdzona(s) || kat[v]! > WKLESLE) continue;
      let [nx, ny] = kolo ? [x[v]! - kolo.x, y[v]! - kolo.y] : [y[b.b]! - y[b.a]!, x[b.a]! - x[b.b]!];
      const l = Math.hypot(nx, ny);
      [nx, ny] = [nx / l, ny / l];
      const wPoprzek = wynik[3 * v]! * nx * nx + wynik[3 * v + 1]! * ny * ny + 2 * wynik[3 * v + 2]! * nx * ny;
      wynik[3 * v]! -= wPoprzek * nx * nx;
      wynik[3 * v + 1]! -= wPoprzek * ny * ny;
      wynik[3 * v + 2]! -= wPoprzek * nx * ny;
    }
  });
  return wynik;
}
