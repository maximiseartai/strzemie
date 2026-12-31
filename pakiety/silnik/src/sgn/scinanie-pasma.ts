import { nosnoscBetonu, type BetonPrzebicia } from '../przebicie/nosnosc.ts';

export interface PasmoScinane {
  readonly v: number;
  readonly h: number;
  readonly d: number;
  readonly ro: number;
  readonly beton: BetonPrzebicia;
  readonly fyk: number;
  readonly fywd: number;
}

export interface PretyNaScinanie {
  readonly cotTheta: number;
  readonly potrzebne: number;
  readonly najmniej: number;
  readonly aswCm2NaM2: number;
}

export type ZbrojenieNaScinanie =
  | { readonly rodzaj: 'niepotrzebne' }
  | { readonly rodzaj: 'dobrane'; readonly prety: PretyNaScinanie }
  | { readonly rodzaj: 'niewystarczy'; readonly powod: 'beton krzyzulcow' | 'cienka plyta' };

export interface WynikScinaniaPasma {
  readonly dane: PasmoScinane;
  readonly k: number;
  readonly vMin: number;
  readonly vRdc: number;
  readonly nosnoscBetonu: number;
  readonly nosnoscKrzyzulcow: number;
  readonly samBeton: number;
  readonly zbrojenie: ZbrojenieNaScinanie;
  readonly wykorzystanie: number;
}

const RAMIE_DO_D = 0.9;

const COT_NAJWIEKSZY = 2;

const NAJCIENSZA_ZE_ZBROJENIEM_MM = 200;

const CM2_NA_M2 = 1e4;

const oslabiony = (fck: number): number => 0.6 * (1 - fck / 250);

export function scinaniePasma(dane: PasmoScinane): WynikScinaniaPasma {
  const { h, d, ro, beton, fyk, fywd } = dane;
  const v = Math.abs(dane.v);
  const { k, vMin, vRdc } = nosnoscBetonu(beton, { d, ro });
  const [nosnosc, nosnoscKrzyzulcow] = [vRdc * d, 0.5 * RAMIE_DO_D * d * oslabiony(beton.fck) * beton.fcd];
  const [samBeton, krzyzulce] = [v / nosnosc, v / nosnoscKrzyzulcow];
  const wspolne = { dane, k, vMin, vRdc, nosnoscBetonu: nosnosc, nosnoscKrzyzulcow, samBeton };

  if (samBeton <= 1) return { ...wspolne, zbrojenie: { rodzaj: 'niepotrzebne' }, wykorzystanie: samBeton };

  if (krzyzulce > 1) return { ...wspolne, zbrojenie: { rodzaj: 'niewystarczy', powod: 'beton krzyzulcow' }, wykorzystanie: krzyzulce };

  if (h < NAJCIENSZA_ZE_ZBROJENIEM_MM) return { ...wspolne, zbrojenie: { rodzaj: 'niewystarczy', powod: 'cienka plyta' }, wykorzystanie: samBeton };
  const cotTheta = Math.min(COT_NAJWIEKSZY, 1 / Math.tan(0.5 * Math.asin(krzyzulce)));
  const potrzebne = (CM2_NA_M2 * v) / (RAMIE_DO_D * d * fywd * cotTheta);
  const najmniej = (CM2_NA_M2 * 0.08 * Math.sqrt(beton.fck)) / fyk;

  return { ...wspolne, zbrojenie: { rodzaj: 'dobrane', prety: { cotTheta, potrzebne, najmniej, aswCm2NaM2: Math.max(potrzebne, najmniej) } }, wykorzystanie: v / ((nosnoscKrzyzulcow * 2) / (cotTheta + 1 / cotTheta)) };
}
