import { kolejnePary } from '../krotki.ts';
import { drugi, type KierunekStopy, type WKierunkach } from '../stopa/dane.ts';
import type { PunktRzutu } from '../stopa/pole.ts';

export interface OdcinekObwodu {
  readonly rodzaj: 'odcinek';
  readonly od: PunktRzutu;
  readonly do: PunktRzutu;
}

export interface LukObwodu {
  readonly rodzaj: 'luk';
  readonly s: PunktRzutu;
  readonly r: number;
  readonly kat: readonly [number, number];
}

export type Kawalek = OdcinekObwodu | LukObwodu;

export interface SumaObwodu {
  readonly u: number;
  readonly SL: number;
  readonly SB: number;
}

export function sumaObwodu(kawalki: readonly Kawalek[]): SumaObwodu {
  let [u, SL, SB] = [0, 0, 0];

  for (const k of kawalki) {
    if (k.rodzaj === 'luk') {
      const [f, g] = k.kat;
      u += k.r * (g - f);
      SL += k.r * (k.s.L * (g - f) + k.r * (Math.sin(g) - Math.sin(f)));
      SB += k.r * (k.s.B * (g - f) - k.r * (Math.cos(g) - Math.cos(f)));
    } else {
      const l = Math.hypot(k.do.L - k.od.L, k.do.B - k.od.B);
      u += l;
      SL += (l * (k.od.L + k.do.L)) / 2;
      SB += (l * (k.od.B + k.do.B)) / 2;
    }
  }

  return { u, SL, SB };
}

export const dlugoscKawalka = (k: Kawalek): number => sumaObwodu([k]).u;

function skladnikiLuku({ s, r, kat: [f, g] }: LukObwodu, os: KierunekStopy, x0: number): number[] {
  const faza = os === 'L' ? 0 : Math.PI / 2;
  const c = s[os] - x0;
  const F = (x: number) => r * (c * x + r * Math.sin(x - faza));
  const zera = Math.abs(c) < r ? [Math.acos(-c / r), -Math.acos(-c / r)].flatMap((z) => [z + faza, z + faza + 2 * Math.PI]).filter((z) => z > f && z < g) : [];

  return kolejnePary([f, ...zera.toSorted((a, b) => a - b), g]).map(([od, dokad]) => Math.abs(F(dokad) - F(od)));
}

export function wskaznik(kawalki: readonly Kawalek[], os: KierunekStopy, x0: number): number {
  let W = 0;

  for (const k of kawalki) {
    if (k.rodzaj === 'luk') for (const skladnik of skladnikiLuku(k, os, x0)) W += skladnik;
    else {
      const [x, y] = [k.od[os] - x0, k.do[os] - x0];
      const l = Math.hypot(k.do.L - k.od.L, k.do.B - k.od.B);
      W += x * y >= 0 ? (l * Math.abs(x + y)) / 2 : (l * (x * x + y * y)) / (2 * Math.abs(x - y));
    }
  }

  return W;
}

const TABLICA_K = [[0.5, 0.45], [1, 0.6], [2, 0.7], [3, 0.8]] as const;

const K_NAJWIEKSZE = 0.8;

export function czescMomentu(c1: number, c2: number): number {
  const s = c1 / c2;

  for (const [[s0, k0], [s1, k1]] of kolejnePary(TABLICA_K)) if (s <= s1) return k0 + ((k1 - k0) * Math.max(0, s - s0)) / (s1 - s0);

  return K_NAJWIEKSZE;
}

const K_KOLA = 0.6;

export const udzialMomentu = ({ bok, promien }: { readonly bok: WKierunkach<number>; readonly promien: number | null }, k: KierunekStopy): number => (promien === null ? czescMomentu(bok[k], bok[drugi(k)]) : K_KOLA);
