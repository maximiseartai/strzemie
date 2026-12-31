import type { IdWidoku } from '../scena/kadr.ts';
import type { Os, Punkt } from '@strzemie/edycja/uklad';
import type { Katy } from './prawo.ts';

type Radiany = number;

type PikseliNaMetr = number;

type Piksele = number;

export interface Kamera {
  az: Radiany;
  el: Radiany;
  s: PikseliNaMetr;
  srodek: Punkt;
  cx: Piksele;
  cy: Piksele;
}

export const KIERUNKI_KAMERY: Record<IdWidoku, { az: number; el: number }> = { bok: { az: 0, el: 0 }, przod: { az: Math.PI / 2, el: 0 }, gora: { az: 0, el: Math.PI / 2 }, start: { az: -0.6, el: 0.38 } };

export const PIERWSZA: Kamera = { ...KIERUNKI_KAMERY.bok, s: 60, srodek: { x: 3, y: 1.5, z: 0 }, cx: 700, cy: 400 };

export interface OsieKamery {
  prawo: Punkt;
  gora: Punkt;
  oko: Punkt;
}

export function osieKamery({ az, el }: Pick<Kamera, 'az' | 'el'>): OsieKamery {
  const [sa, ca, se, ce] = [Math.sin(az), Math.cos(az), Math.sin(el), Math.cos(el)];

  return { prawo: { x: ca, y: 0, z: -sa }, gora: { x: -sa * se, y: ce, z: -ca * se }, oko: { x: sa * ce, y: se, z: ca * ce } };
}

export const iloczyn = (a: Punkt, b: Punkt): number => a.x * b.x + a.y * b.y + a.z * b.z;

export type Px = readonly [number, number];

export type Rzut = (p: Punkt) => Px;

export function rzut(k: Kamera): Rzut {
  const { prawo, gora } = osieKamery(k);

  return (p) => {
    const d = { x: p.x - k.srodek.x, y: p.y - k.srodek.y, z: p.z - k.srodek.z };

    return [k.cx + k.s * iloczyn(d, prawo), k.cy - k.s * iloczyn(d, gora)];
  };
}

export function rzutKierunku(k: Kamera, v: Punkt): Px {
  const { prawo, gora } = osieKamery(k);

  return [k.s * iloczyn(v, prawo), -k.s * iloczyn(v, gora)];
}

export const glebia = (k: Kamera, p: Punkt): number => iloczyn(p, osieKamery(k).oko);

export function naPlaszczyznie(k: Kamera, [x, y]: Px, os: Os, wartosc: number): Punkt | null {
  const { prawo, gora, oko } = osieKamery(k);

  if (Math.abs(oko[os]) < 1e-3) return null;
  const [a, b] = [(x - k.cx) / k.s, (k.cy - y) / k.s];
  const p = (q: Os) => k.srodek[q] + a * prawo[q] + b * gora[q];
  const t = (wartosc - p(os)) / oko[os];

  return { x: p('x') + t * oko.x, y: p('y') + t * oko.y, z: p('z') + t * oko.z, [os]: wartosc };
}

export const zUkosa = ({ az, el }: Pick<Kamera, 'az' | 'el'>): boolean => Math.abs(Math.sin(2 * az)) > 0.05 || Math.abs(Math.sin(2 * el)) > 0.05;

export function naWprost(k: Pick<Kamera, 'az' | 'el'>): Os {
  const { oko } = osieKamery(k);
  const [x, y, z] = [Math.abs(oko.x), Math.abs(oko.y), Math.abs(oko.z)];

  return z >= x - 1e-9 && z >= y - 1e-9 ? 'z' : y >= x ? 'y' : 'x';
}

export const katyKamery = ({ az, el }: Pick<Kamera, 'az' | 'el'>): Katy => ({ obrot: az, wzniesienie: el });
