import { dlugosc, iloczynSkalarny, iloczynWektorowy, OSIE, type Macierz3, type Os, type Wektor3 } from '@strzemie/silnik';

const doJednostki = (v: Wektor3): Wektor3 => [v[0] / dlugosc(v), v[1] / dlugosc(v), v[2] / dlugosc(v)];

export const KU_PATRZACEMU = doJednostki([1, 0.72, 0.6]);

export const W_PRAWO = doJednostki(iloczynWektorowy([0, 0, 1], KU_PATRZACEMU));

export const W_GORE = iloczynWektorowy(KU_PATRZACEMU, W_PRAWO);

export type PunktEkranu = readonly [number, number];

export interface Rzut3D {
  srodek: PunktEkranu;
  pxNaJednostke: number;
}

export const naEkran = ({ srodek, pxNaJednostke }: Rzut3D, p: Wektor3): PunktEkranu => [
  srodek[0] + pxNaJednostke * iloczynSkalarny(p, W_PRAWO),
  srodek[1] - pxNaJednostke * iloczynSkalarny(p, W_GORE),
];

export const naProstych = (...skladniki: readonly (readonly [number, Wektor3])[]): Wektor3 => [
  skladniki.reduce((suma, [k, v]) => suma + k * v[0], 0),
  skladniki.reduce((suma, [k, v]) => suma + k * v[1], 0),
  skladniki.reduce((suma, [k, v]) => suma + k * v[2], 0),
];

export interface Sciana {
  os: Os;
  strona: 1 | -1;
  normalna: Wektor3;
  naroza: readonly Wektor3[];
  widoczna: boolean;
}

const POZOSTALE_OSIE: Record<Os, readonly [Os, Os]> = { 0: [1, 2], 1: [0, 2], 2: [0, 1] };

const OBIEG = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

export function scianyKostki(osie: Macierz3): Sciana[] {
  return OSIE.flatMap((os) => ([1, -1] as const).map((strona): Sciana => {
    const [a, b] = POZOSTALE_OSIE[os];
    const normalna = naProstych([strona, osie[os]]);

    return {
      os,
      strona,
      normalna,
      naroza: OBIEG.map(([i, j]) => naProstych([strona, osie[os]], [i, osie[a]], [j, osie[b]])),
      widoczna: iloczynSkalarny(normalna, KU_PATRZACEMU) > 1e-9,
    };
  }));
}

export function przekrojKostki(normalna: Wektor3): Wektor3[] {
  const punkty: Wektor3[] = [];

  for (const os of OSIE) {
    const [a, b] = POZOSTALE_OSIE[os];

    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) {
        const reszta = normalna[a] * i + normalna[b] * j;
        const t = -reszta / normalna[os];

        if (!Number.isFinite(t) || Math.abs(t) > 1 + 1e-9) continue;

        const p: [number, number, number] = [0, 0, 0];
        p[os] = t;
        p[a] = i;
        p[b] = j;

        if (punkty.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) > 1e-6)) punkty.push(p);
      }
    }
  }

  const pierwszy = punkty[0];

  if (!pierwszy) return [];

  const u = doJednostki(pierwszy);
  const v = iloczynWektorowy(normalna, u);
  const kat = (p: Wektor3) => Math.atan2(iloczynSkalarny(p, v), iloczynSkalarny(p, u));

  return punkty.toSorted((p, q) => kat(p) - kat(q));
}
