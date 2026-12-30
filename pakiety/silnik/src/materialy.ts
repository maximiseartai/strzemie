/** Własności betonu wg tablicy 3.1 PN-EN 1992-1-1 i stali zbrojeniowej. MPa, odkształcenia bezwymiarowe. */
import type { GatunekStali, KlasaBetonu } from './schemat.ts';

export interface Beton {
  klasa: KlasaBetonu;
  fck: number;
  fckCube: number;
  fcm: number;
  fctm: number;
  fctk005: number;
  Ecm: number;
  /** Wykres nieliniowy 3.14. */
  epsC1: number;
  epsCu1: number;
  /** Wykres paraboliczno-prostokątny 3.17. */
  epsC2: number;
  epsCu2: number;
  n: number;
  epsC3: number;
  epsCu3: number;
  /** Blok prostokątny 3.19 do 3.22. */
  lambda: number;
  eta: number;
}

export interface Stal {
  gatunek: GatunekStali;
  fyk: number;
  /** Stosunek f_t / f_y. */
  k: number;
  epsUk: number;
  Es: number;
  zebrowana: boolean;
}

export function betonKlasy(klasa: KlasaBetonu): Beton {
  const [fck, fckCube] = klasa.slice(1).split('/').map(Number) as [number, number];
  const fcm = fck + 8;
  const fctm = fck <= 50 ? 0.3 * fck ** (2 / 3) : 2.12 * Math.log(1 + fcm / 10);
  const wysoki = fck > 50;
  const reszta = ((90 - fck) / 100) ** 4;
  return {
    klasa,
    fck,
    fckCube,
    fcm,
    fctm,
    fctk005: 0.7 * fctm,
    Ecm: 22_000 * (fcm / 10) ** 0.3,
    epsC1: Math.min(0.7 * fcm ** 0.31, 2.8) / 1000,
    epsCu1: (wysoki ? 2.8 + 27 * ((98 - fcm) / 100) ** 4 : 3.5) / 1000,
    epsC2: (wysoki ? 2 + 0.085 * (fck - 50) ** 0.53 : 2) / 1000,
    epsCu2: (wysoki ? 2.6 + 35 * reszta : 3.5) / 1000,
    n: wysoki ? 1.4 + 23.4 * reszta : 2,
    epsC3: (wysoki ? 1.75 + (0.55 * (fck - 50)) / 40 : 1.75) / 1000,
    epsCu3: (wysoki ? 2.6 + 35 * reszta : 3.5) / 1000,
    lambda: wysoki ? 0.8 - (fck - 50) / 400 : 0.8,
    eta: wysoki ? 1 - (fck - 50) / 200 : 1,
  };
}

const ES = 200_000;

/** Gatunki historyczne służą do oceny istniejących belek. Źródła w research/02-materialy-sgu-nieliniowosc.md. */
export const STALE: Record<GatunekStali, Stal> = {
  B500A: { gatunek: 'B500A', fyk: 500, k: 1.05, epsUk: 0.025, Es: ES, zebrowana: true },
  B500B: { gatunek: 'B500B', fyk: 500, k: 1.08, epsUk: 0.05, Es: ES, zebrowana: true },
  B500C: { gatunek: 'B500C', fyk: 500, k: 1.15, epsUk: 0.075, Es: ES, zebrowana: true },
  B500SP: { gatunek: 'B500SP', fyk: 500, k: 1.15, epsUk: 0.08, Es: ES, zebrowana: true },
  RB500W: { gatunek: 'RB500W', fyk: 500, k: 1.08, epsUk: 0.05, Es: ES, zebrowana: true },
  '34GS': { gatunek: '34GS', fyk: 410, k: 1.05, epsUk: 0.05, Es: ES, zebrowana: true },
  '18G2': { gatunek: '18G2', fyk: 355, k: 1.05, epsUk: 0.05, Es: ES, zebrowana: true },
  St3SX: { gatunek: 'St3SX', fyk: 240, k: 1.05, epsUk: 0.05, Es: ES, zebrowana: false },
  St0S: { gatunek: 'St0S', fyk: 220, k: 1.05, epsUk: 0.05, Es: ES, zebrowana: false },
};

export const stalGatunku = (gatunek: GatunekStali): Stal => STALE[gatunek];
