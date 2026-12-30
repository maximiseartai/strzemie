/** W którym trójkącie leży punkt. Ekran pyta o to przy każdym ruchu myszy, a linie sił kilka tysięcy razy na klatkę. */
import type { Punkt } from '../schemat.ts';
import type { Siatka } from './index.ts';

export interface Miejsce {
  /** Numer trójkąta. */
  t: number;
  /** Współrzędne trójkątne. */
  l: [number, number, number];
}

export type Szukacz = (x: number, y: number) => Miejsce | null;

const LUZ = 1e-9;

export function szukacz({ x, y, wierzcholki, trojkaty }: Siatka): Szukacz {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < wierzcholki; i++) { x0 = Math.min(x0, x[i]!); y0 = Math.min(y0, y[i]!); x1 = Math.max(x1, x[i]!); y1 = Math.max(y1, y[i]!); }
  const ile = trojkaty.length / 3;
  const bok = Math.sqrt(((x1 - x0) * (y1 - y0)) / ile);
  const [nx, ny] = [Math.max(1, Math.ceil((x1 - x0) / bok)), Math.max(1, Math.ceil((y1 - y0) / bok))];
  const kratki: number[][] = Array.from({ length: nx * ny }, () => []);
  const wKratce = (v: number, od: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor((v - od) / bok)));
  for (let t = 0; t < ile; t++) {
    const [a, b, c] = [trojkaty[3 * t]!, trojkaty[3 * t + 1]!, trojkaty[3 * t + 2]!];
    const [i0, i1] = [wKratce(Math.min(x[a]!, x[b]!, x[c]!), x0, nx), wKratce(Math.max(x[a]!, x[b]!, x[c]!), x0, nx)];
    const [j0, j1] = [wKratce(Math.min(y[a]!, y[b]!, y[c]!), y0, ny), wKratce(Math.max(y[a]!, y[b]!, y[c]!), y0, ny)];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) kratki[j * nx + i]!.push(t);
  }
  return (px, py) => {
    if (!(px >= x0 - LUZ && px <= x1 + LUZ && py >= y0 - LUZ && py <= y1 + LUZ)) return null;
    for (const t of kratki[wKratce(py, y0, ny) * nx + wKratce(px, x0, nx)]!) {
      const [a, b, c] = [trojkaty[3 * t]!, trojkaty[3 * t + 1]!, trojkaty[3 * t + 2]!];
      const [bx, by, cx, cy] = [x[b]! - x[a]!, y[b]! - y[a]!, x[c]! - x[a]!, y[c]! - y[a]!];
      const [qx, qy] = [px - x[a]!, py - y[a]!];
      const d = bx * cy - by * cx;
      const [l2, l3] = [(qx * cy - qy * cx) / d, (bx * qy - by * qx) / d];
      const l1 = 1 - l2 - l3;
      if (l1 >= -LUZ && l2 >= -LUZ && l3 >= -LUZ) return { t, l: [l1, l2, l3] };
    }
    return null;
  };
}

/** Część wielokąta wypukłego, która leży w trójkącie `t`. */
export function wspolnaCzesc({ x, y, trojkaty }: Siatka, t: number, wielokat: readonly Punkt[]): Punkt[] {
  let w = [...wielokat];
  for (let i = 0; i < 3 && w.length > 2; i++) {
    const [a, b] = [trojkaty[3 * t + i]!, trojkaty[3 * t + ((i + 1) % 3)]!];
    const [ax, ay, dx, dy] = [x[a]!, y[a]!, x[b]! - x[a]!, y[b]! - y[a]!];
    const strona = (p: Punkt) => dx * (p.y - ay) - dy * (p.x - ax);
    const nowy: Punkt[] = [];
    w.forEach((p, j) => {
      const q = w[(j + 1) % w.length]!;
      const [sp, sq] = [strona(p), strona(q)];
      if (sp >= 0) nowy.push(p);
      if (sp * sq < 0) { const c = sp / (sp - sq); nowy.push({ x: p.x + c * (q.x - p.x), y: p.y + c * (q.y - p.y) }); }
    });
    w = nowy;
  }
  return w.length > 2 ? w : [];
}
