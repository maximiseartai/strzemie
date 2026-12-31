import { DOMYSLNE } from '../domyslne.ts';
import type { Beton, Stal } from '../materialy.ts';
import { fazaI, fazaII, type FazaII } from './odpowiedz.ts';
import { pelzanie, skurcz } from './reologia.ts';
import type { PrzekrojZelbetowy } from './rownowaga.ts';
import { KT, roznicaOdksztalcen, rozstawRys, wysokoscEfektywna, zasiegPreta } from './rysy.ts';

const PASMO_MM = 1000;

const NMM_W_KNM = 1e6;

export interface WarstwaPasma {
  readonly As: number;
  readonly d: number;
}

export interface PretyRozciagane extends WarstwaPasma {
  readonly fi: number;
  readonly odstep: number;
  readonly c: number;
}

export interface OtoczeniePasma {
  readonly wilgotnosc: number;
  readonly wiekObciazenia: number;
}

export interface PasmoZginane {
  readonly h: number;
  readonly rozciagane: PretyRozciagane;
  readonly przeciwne: WarstwaPasma | null;
  readonly beton: Beton;
  readonly stal: Stal;
  readonly otoczenie: OtoczeniePasma;
}

export interface PoLatach {
  readonly phi: number;
  readonly epsCs: number;
  readonly EcEff: number;
  readonly alfaE: number;
}

export function pasmoPoLatach({ h, beton, stal, otoczenie: { wilgotnosc: RH, wiekObciazenia: t0 } }: Pick<PasmoZginane, 'h' | 'beton' | 'stal' | 'otoczenie'>): PoLatach {
  const wspolne = { RH, h0: h, cement: DOMYSLNE.cement };
  const { phi } = pelzanie({ ...wspolne, fcm: beton.fcm, t0 });
  const EcEff = beton.Ecm / (1 + phi);

  return { phi, EcEff, epsCs: skurcz({ ...wspolne, fck: beton.fck }).epsCs, alfaE: stal.Es / EcEff };
}

export function przekrojPasma({ h, rozciagane, przeciwne }: Pick<PasmoZginane, 'h' | 'przeciwne'> & { readonly rozciagane: WarstwaPasma }): PrzekrojZelbetowy {
  return { h, pasma: [{ y0: 0, y1: h, b: PASMO_MM }], prety: [{ y: h - rozciagane.d, As: rozciagane.As }, ...(przeciwne && przeciwne.As > 0 ? [{ y: przeciwne.d, As: przeciwne.As }] : [])] };
}

export function momentRysujacyPasma(przekroj: PrzekrojZelbetowy, beton: Beton, stal: Stal): number {
  const { I, yc } = fazaI(przekroj, stal.Es / beton.Ecm);

  return (beton.fctm * I) / yc / NMM_W_KNM;
}

export interface MomentyPasma {
  readonly prawieStaly: number;
  readonly charakterystyczny: number;
}

export interface RysaPasma {
  readonly Mcr: number;
  readonly poLatach: PoLatach;
  readonly faza: FazaII;
  readonly x: number;
  readonly sigmaS: number;
  readonly hcEf: number;
  readonly ro: number;
  readonly rzadkie: boolean;
  readonly zaGleboko: boolean;
  readonly srMax: number;
  readonly roznica: number;
  readonly zarysowane: boolean;
  readonly w: number;
}

export function rysaPasma(pasmo: PasmoZginane, { prawieStaly, charakterystyczny }: MomentyPasma): RysaPasma {
  const { h, rozciagane: { As, d, fi, odstep, c }, beton, stal } = pasmo;
  const przekroj = przekrojPasma(pasmo);
  const poLatach = pasmoPoLatach(pasmo);
  const faza = fazaII(przekroj, poLatach.alfaE);
  const Mcr = momentRysujacyPasma(przekroj, beton, stal);
  const x = h - faza.yOsi;
  const sigmaS = (poLatach.alfaE * prawieStaly * NMM_W_KNM * (d - x)) / faza.I;
  const hcEf = wysokoscEfektywna({ h, d, x });
  const [ro, rzadkie, zaGleboko] = [As / (PASMO_MM * hcEf), odstep > zasiegPreta(c, fi), h - d > hcEf];
  const srMax = rzadkie || zaGleboko ? 1.3 * (h - x) : rozstawRys({ c, fi, ro, zebrowane: stal.zebrowana });
  const roznica = zaGleboko ? (sigmaS / stal.Es) * ((h - x) / (d - x)) : roznicaOdksztalcen({ epsS: sigmaS / stal.Es, kt: KT.dlugotrwale, fctEff: beton.fctm, ro, alfaE: stal.Es / beton.Ecm, Es: stal.Es });
  const zarysowane = charakterystyczny > Mcr;

  return { Mcr, poLatach, faza, x, sigmaS, hcEf, ro, rzadkie, zaGleboko, srMax, roznica, zarysowane, w: zarysowane ? srMax * roznica : 0 };
}
