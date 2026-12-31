/**
 * Sprężysty środek ścinania dowolnego przekroju, także z otworem: siła boczna przyłożona na jego wysokości nie skręca belki.
 *
 * Wzory na cienkie ścianki mylą się w grubych przekrojach betonowych nawet o 12% wysokości, więc liczymy funkcję spaczenia ω metodą
 * elementów skończonych: ∫∇ω·∇v = ∫(z·∂v/∂y - y·∂v/∂z), warunki na brzegach, także na otworze, wychodzą z tego zapisu same.
 * Środek ścinania to punkt, względem którego spaczenie nie ma części liniowej w y i z (Trefftz). Zarysowany żelbet ma go gdzie indziej,
 * ale norma nie mówi gdzie, więc to przyjęcie własne.
 */
import type { Kawalek } from './geometria.ts';

/** Tyle elementów mieści się w grubości najcieńszej ścianki i najwyżej tyle na dłuższym boku. */
const W_GRUBOSCI = 3;
const NA_BOKU = 36;
/** Punkty Gaussa na [0, 1], po dwa w każdym kierunku. */
const GAUSS = [0.5 - Math.sqrt(1 / 12), 0.5 + Math.sqrt(1 / 12)] as const;
/** Na tylu wysokościach elementu mierzymy, jaka jego część leży w betonie. Potrzebne tylko przy skosach. */
const PROBY = 4;

/** Linie siatki przechodzą przez wszystkie krawędzie, a dłuższe odcinki dzielą się równo. */
function linie(krawedzie: readonly number[], krok: number): number[] {
  const k = [...new Set(krawedzie)].sort((a, b) => a - b).filter((v, i, t) => i === 0 || v - t[i - 1]! > 1e-6);
  return k.flatMap((v, i) => {
    if (i === 0) return [v];
    const od = k[i - 1]!;
    const n = Math.max(1, Math.ceil((v - od) / krok - 1e-9));
    return Array.from({ length: n }, (_, j) => od + ((v - od) * (j + 1)) / n);
  });
}

/** Wysokość środka ścinania od spodu, mm. */
export function srodekScinania(
  kawalki: readonly Kawalek[], { h, najcienszy, yc, zc, I, Ibok, D }: { h: number; najcienszy: number; yc: number; zc: number; I: number; Ibok: number; D: number },
): number {
  const zKrawedzie = kawalki.flatMap(({ dol, gora }) => [dol.od, dol.do, gora.od, gora.do]);
  const szerokosc = Math.max(...zKrawedzie) - Math.min(...zKrawedzie);
  const krok = Math.max(najcienszy / W_GRUBOSCI, Math.max(h, szerokosc) / NA_BOKU);
  const ys = linie(kawalki.flatMap((k) => [k.y0, k.y1]), krok);
  const zs = linie(zKrawedzie, krok);
  const wBetonie = (i: number, j: number): number => {
    const [y0, y1, z0, z1] = [ys[i]!, ys[i + 1]!, zs[j]!, zs[j + 1]!];
    let suma = 0;
    for (const k of kawalki) {
      if (k.y1 <= y0 + 1e-6 || k.y0 >= y1 - 1e-6) continue;
      const prosty = k.dol.od === k.gora.od && k.dol.do === k.gora.do;
      const n = prosty ? 1 : PROBY;
      for (let q = 0; q < n; q++) {
        const t = (y0 + ((q + 0.5) * (y1 - y0)) / n - k.y0) / (k.y1 - k.y0);
        suma += Math.max(0, Math.min(z1, k.dol.do + (k.gora.do - k.dol.do) * t) - Math.max(z0, k.dol.od + (k.gora.od - k.dol.od) * t)) / (z1 - z0) / n;
      }
    }
    return suma;
  };

  // Węzły numerujemy wzdłuż krótszego boku siatki, żeby macierz miała wąskie pasmo.
  const wzdluzZ = zs.length <= ys.length;
  const numery = new Int32Array(ys.length * zs.length).fill(-1);
  const indeks = (i: number, j: number) => (wzdluzZ ? i * zs.length + j : j * ys.length + i);
  const elementy: { i: number; j: number; udzial: number }[] = [];
  for (let i = 0; i + 1 < ys.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const udzial = wBetonie(i, j);
    if (udzial < 1e-3) continue;
    elementy.push({ i, j, udzial });
    for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]] as const) numery[indeks(a, b)] = 0;
  }
  let ile = 0;
  for (let k = 0; k < numery.length; k++) if (numery[k] === 0) numery[k] = ile++;
  const wezly = elementy.map(({ i, j }) => ([[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]] as const).map(([a, b]) => numery[indeks(a, b)]!));
  const pasmo = wezly.reduce((m, w) => Math.max(m, Math.max(...w) - Math.min(...w)), 0) + 1;

  // Macierz symetryczna, w wierszu i kolumny od i - pasmo + 1 do i.
  const K = new Float64Array(ile * pasmo);
  const w = new Float64Array(ile);
  // ∫N·y i ∫N·z, potrzebne na końcu do części liniowej spaczenia.
  const [Ny, Nz] = [new Float64Array(ile), new Float64Array(ile)];
  elementy.forEach(({ i, j, udzial }, e) => {
    const [y0, z0, a, b] = [ys[i]! - yc, zs[j]! - zc, ys[i + 1]! - ys[i]!, zs[j + 1]! - zs[j]!];
    const waga = (udzial * a * b) / 4;
    for (const s of GAUSS) for (const t of GAUSS) {
      const [y, z] = [y0 + a * s, z0 + b * t];
      const N = [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t];
      const poY = [-(1 - t) / a, (1 - t) / a, -t / a, t / a];
      const poZ = [-(1 - s) / b, -s / b, (1 - s) / b, s / b];
      for (let p = 0; p < 4; p++) {
        const r = wezly[e]![p]!;
        w[r]! += waga * (z * poY[p]! - y * poZ[p]!);
        Ny[r]! += waga * N[p]! * y;
        Nz[r]! += waga * N[p]! * z;
        for (let q = 0; q < 4; q++) {
          const c = wezly[e]![q]!;
          if (c <= r) K[r * pasmo + c - r + pasmo - 1]! += waga * (poY[p]! * poY[q]! + poZ[p]! * poZ[q]!);
        }
      }
    }
  });
  // Spaczenie jest określone z dokładnością do stałej, więc jeden węzeł trzymamy w miejscu.
  K[pasmo - 1]! *= 1e6;

  // Rozkład Cholesky'ego w paśmie i dwa podstawienia.
  const L = (r: number, c: number) => r * pasmo + c - r + pasmo - 1;
  for (let r = 0; r < ile; r++) {
    const od = Math.max(0, r - pasmo + 1);
    for (let c = od; c <= r; c++) {
      let s = K[L(r, c)]!;
      for (let k = Math.max(od, c - pasmo + 1); k < c; k++) s -= K[L(r, k)]! * K[L(c, k)]!;
      K[L(r, c)] = c === r ? Math.sqrt(s) : s / K[L(c, c)]!;
    }
    let s = w[r]!;
    for (let k = od; k < r; k++) s -= K[L(r, k)]! * w[k]!;
    w[r] = s / K[L(r, r)]!;
  }
  for (let r = ile - 1; r >= 0; r--) {
    w[r]! /= K[L(r, r)]!;
    for (let k = Math.max(0, r - pasmo + 1); k < r; k++) w[k]! -= K[L(r, k)]! * w[r]!;
  }
  let [Sy, Sz] = [0, 0];
  for (let r = 0; r < ile; r++) {
    Sy += w[r]! * Ny[r]!;
    Sz += w[r]! * Nz[r]!;
  }
  // ω względem środka ścinania to ω - z_s·y + y_s·z. Szukamy takiego y_s i z_s, żeby ∫ω·y i ∫ω·z były zerem.
  return yc + (-Sz * I + Sy * D) / (I * Ibok - D * D);
}
