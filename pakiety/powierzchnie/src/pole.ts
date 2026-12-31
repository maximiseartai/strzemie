/** Wartości dla ekranu: w wierzchołkach siatki do pokolorowania i w dowolnym punkcie pod kursorem. MPa, mm, kNm/m. */
import type { PoliczonaPlyta, StanPlyty } from './plyta.ts';
import type { Punkt } from './schemat.ts';
import { szukacz, type Szukacz } from './siatka/miejsce.ts';
import type { PoliczonaTarcza, StanTarczy } from './tarcza.ts';

/** Kierunki główne w punkcie: 1 = większe (rozciąganie), 2 = mniejsze (ściskanie). */
export interface Glowne {
  s1: number;
  s2: number;
  /** Kąt kierunku 1 od osi x, radiany, od −π/2 do π/2. */
  kat: number;
}

export function glowne(x: number, y: number, xy: number): Glowne {
  const [srodek, promien] = [(x + y) / 2, Math.hypot((x - y) / 2, xy)];
  return { s1: srodek + promien, s2: srodek - promien, kat: Math.atan2(2 * xy, x - y) / 2 };
}

export const WIELKOSCI_TARCZY = ['sigmaX', 'sigmaY', 'tau', 'sigma1', 'sigma2', 'ruch'] as const;
export type WielkoscTarczy = (typeof WIELKOSCI_TARCZY)[number];

export const WIELKOSCI_PLYTY = ['Mx', 'My', 'Mxy', 'M1', 'M2', 'ugiecie'] as const;
export type WielkoscPlyty = (typeof WIELKOSCI_PLYTY)[number];

const zGlownych = (g: Glowne, ktore: 1 | 2): number => (ktore === 1 ? g.s1 : g.s2);

/** Po jednej wartości na wierzchołek `siatka.trojkaty`, w tej samej kolejności co `siatka.x`. Ruch jest długością przesunięcia. */
export function poleTarczy(w: Pick<PoliczonaTarcza, 'siatka'>, stan: Pick<StanTarczy, 'naprezenia' | 'ruch'>, wielkosc: WielkoscTarczy): Float32Array {
  if (wielkosc !== 'ruch') return naprezeniaWWierzcholkach(w, stan, wielkosc);
  const { ruch } = stan;
  return Float32Array.from({ length: w.siatka.wierzcholki }, (_, i) => 1000 * Math.hypot(ruch[2 * i]!, ruch[2 * i + 1]!));
}

export function naprezeniaWWierzcholkach({ siatka: { wierzcholki } }: Pick<PoliczonaTarcza, 'siatka'>, { naprezenia: s }: Pick<StanTarczy, 'naprezenia'>, wielkosc: Exclude<WielkoscTarczy, 'ruch'>): Float32Array {
  const k = WIELKOSCI_TARCZY.indexOf(wielkosc);
  return Float32Array.from({ length: wierzcholki }, (_, i) => (k < 3 ? s[3 * i + k]! / 1000 : zGlownych(glowne(s[3 * i]!, s[3 * i + 1]!, s[3 * i + 2]!), k === 3 ? 1 : 2) / 1000));
}

export function polePlyty({ siatka: { wierzcholki } }: Pick<PoliczonaPlyta, 'siatka'>, { momenty: m, ruch }: Pick<StanPlyty, 'momenty' | 'ruch'>, wielkosc: WielkoscPlyty): Float32Array {
  const k = WIELKOSCI_PLYTY.indexOf(wielkosc);
  return Float32Array.from({ length: wierzcholki }, (_, i) => {
    if (wielkosc === 'ugiecie') return 1000 * ruch[3 * i]!;
    return k < 3 ? m[3 * i + k]! : zGlownych(glowne(m[3 * i]!, m[3 * i + 1]!, m[3 * i + 2]!), k === 3 ? 1 : 2);
  });
}

/** σ_x, σ_y, τ_xy w dowolnym punkcie, kN/m². `null` poza ścianą. */
export type PoleNaprezen = (x: number, y: number) => readonly [number, number, number] | null;

export function poleNaprezen({ siatka }: Pick<PoliczonaTarcza, 'siatka'>, { naprezenia: s }: Pick<StanTarczy, 'naprezenia'>, znajdz: Szukacz = szukacz(siatka)): PoleNaprezen {
  const { trojkaty, srodki } = siatka;
  return (x, y) => {
    const m = znajdz(x, y);
    if (!m) return null;
    const [a, b, c] = m.l;
    const N = [a * (2 * a - 1), b * (2 * b - 1), c * (2 * c - 1), 4 * a * b, 4 * b * c, 4 * c * a];
    let [sx, sy, t] = [0, 0, 0];
    for (let i = 0; i < 6; i++) {
      const v = 3 * (i < 3 ? trojkaty[3 * m.t + i]! : srodki[3 * m.t + i - 3]!);
      sx += N[i]! * s[v]!; sy += N[i]! * s[v + 1]!; t += N[i]! * s[v + 2]!;
    }
    return [sx, sy, t];
  };
}

/** To, co pokazuje dymek pod kursorem na ścianie, MPa. */
export function wPunkcieTarczy(w: Pick<PoliczonaTarcza, 'siatka'>, stan: Pick<StanTarczy, 'naprezenia'>, { x, y }: Punkt): ({ sigmaX: number; sigmaY: number; tau: number } & Glowne) | null {
  const s = poleNaprezen(w, stan)(x, y);
  return s && { sigmaX: s[0] / 1000, sigmaY: s[1] / 1000, tau: s[2] / 1000, ...glowne(s[0] / 1000, s[1] / 1000, s[2] / 1000) };
}

/** Momenty kNm/m i ugięcie mm w punkcie płyty. */
export function wPunkciePlyty({ siatka: { trojkaty }, znajdz }: Pick<PoliczonaPlyta, 'siatka' | 'znajdz'>, { momenty, ruch }: Pick<StanPlyty, 'momenty' | 'ruch'>, { x, y }: Punkt): { Mx: number; My: number; Mxy: number; ugiecie: number } | null {
  const m = znajdz(x, y);
  if (!m) return null;
  const suma = (f: (v: number) => number) => m.l.reduce((s, l, i) => s + l * f(trojkaty[3 * m.t + i]!), 0);
  return { Mx: suma((v) => momenty[3 * v]!), My: suma((v) => momenty[3 * v + 1]!), Mxy: suma((v) => momenty[3 * v + 2]!), ugiecie: 1000 * suma((v) => ruch[3 * v]!) };
}

/** Przecięcie powierzchni kreską od `a` do `b`. */
export interface Przeciecie {
  /** m od `a`. W otworze są NaN, więc wykres sam się tam przerywa. */
  s: Float64Array;
  /** Tarcza: naprężenie w poprzek kreski, MPa. Płyta: moment, który zgina płytę wzdłuż prostopadłej do kreski, kNm/m. */
  wPoprzek: Float64Array;
  /** Tarcza: naprężenie styczne na kresce, MPa. Płyta: moment skręcający, kNm/m. */
  wzdluz: Float64Array;
  /** Tarcza: siły w przekroju, jak w belce: N i V w kN, M w kNm względem środka kreski, dodatni rozciąga koniec `a`. Płyta: M to cały moment na długości kreski. */
  N: number;
  V: number;
  M: number;
}

const NA_PRZECIECIU = 200;

function przetnij(a: Punkt, b: Punkt, grubosc: number | null, wartosci: (x: number, y: number) => readonly [number, number, number] | null): Przeciecie {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  // Kierunek w poprzek kreski, tak żeby kreska z dołu do góry miała go w prawo.
  const [nx, ny] = [(b.y - a.y) / l, -(b.x - a.x) / l];
  const [s, p, t] = [new Float64Array(NA_PRZECIECIU), new Float64Array(NA_PRZECIECIU), new Float64Array(NA_PRZECIECIU)];
  let [N, V, M] = [0, 0, 0];
  const ds = l / NA_PRZECIECIU;
  for (let i = 0; i < NA_PRZECIECIU; i++) {
    s[i] = (i + 0.5) * ds;
    const v = wartosci(a.x + (s[i]! / l) * (b.x - a.x), a.y + (s[i]! / l) * (b.y - a.y));
    p[i] = v ? v[0] * nx * nx + v[1] * ny * ny + 2 * v[2] * nx * ny : NaN;
    t[i] = v ? (v[1] - v[0]) * nx * ny + v[2] * (nx * nx - ny * ny) : NaN;
    if (!v) continue;
    N += p[i]! * ds;
    V += t[i]! * ds;
    M += (grubosc === null ? 1 : l / 2 - s[i]!) * p[i]! * ds;
  }
  if (grubosc === null) return { s, wPoprzek: p, wzdluz: t, N: 0, V: 0, M };
  // Naprężenia weszły w kN/m², wychodzą w MPa.
  return { s, wPoprzek: p.map((v) => v / 1000), wzdluz: t.map((v) => v / 1000), N: N * grubosc, V: V * grubosc, M: M * grubosc };
}

export const przecietaTarcza = (w: Pick<PoliczonaTarcza, 'siatka' | 'dokument'>, stan: Pick<StanTarczy, 'naprezenia'>, a: Punkt, b: Punkt): Przeciecie => przetnij(a, b, w.dokument.grubosc / 1000, poleNaprezen(w, stan));

export const przecietaPlyta = (w: Pick<PoliczonaPlyta, 'siatka' | 'znajdz'>, stan: Pick<StanPlyty, 'momenty' | 'ruch'>, a: Punkt, b: Punkt): Przeciecie =>
  przetnij(a, b, null, (x, y) => { const v = wPunkciePlyty(w, stan, { x, y }); return v && [v.Mx, v.My, v.Mxy]; });
