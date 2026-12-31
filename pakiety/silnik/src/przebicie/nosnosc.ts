import type { PunktRzutu } from '../stopa/pole.ts';
import type { WKierunkach } from '../stopa/dane.ts';
import { udzialMomentu, wskaznik } from './kawalki.ts';
import { czescPozaObwodem, obwodKrytyczny, type Obwod, type PoleObciazenia, type PolozeniePola, type RzutPlyty } from './obwod.ts';

export interface BetonPrzebicia {
  readonly fck: number;
  readonly fcd: number;
  readonly gammaC: number;
}

export interface NosnoscBetonu {
  readonly k: number;
  readonly vMin: number;
  readonly vRdc: number;
  readonly vRdMax: number;
}

export function nosnoscBetonu({ fck, fcd, gammaC }: BetonPrzebicia, { d, ro }: { readonly d: number; readonly ro: number }): NosnoscBetonu {
  const k = Math.min(2, 1 + Math.sqrt(200 / d));
  const vMin = 0.035 * k ** 1.5 * Math.sqrt(fck);

  return { k, vMin, vRdc: Math.max((0.18 / gammaC) * k * Math.cbrt(100 * ro * fck), vMin), vRdMax: 0.4 * 0.6 * (1 - fck / 250) * fcd };
}

export const BETA = { srodek: 1.15, krawedz: 1.4, naroze: 1.5 } as const satisfies Record<PolozeniePola, number>;

export interface SilaPrzebijajaca {
  readonly VEd: number;
  readonly M: WKierunkach<number> | 'nieznany';
}

export interface WplywMomentu {
  readonly beta: number;
  readonly zTablicy: number;
  readonly zMomentu: number;
  readonly mimosrod: PunktRzutu;
  readonly W: WKierunkach<number>;
}

export function wplywMomentu(pole: PoleObciazenia, o: Obwod, { VEd, M }: SilaPrzebijajaca): WplywMomentu {
  const [zTablicy, momenty] = M === 'nieznany' ? [BETA[o.polozenie], { L: 0, B: 0 }] : [1, M];
  const V = Math.abs(VEd);
  const odObwodu = o.polozenie === 'srodek' ? { L: pole.srodek.L - o.srodek.L, B: pole.srodek.B - o.srodek.B } : { L: 0, B: 0 };
  const mimosrod = V > 0 ? { L: momenty.L / V + odObwodu.L, B: momenty.B / V + odObwodu.B } : { L: 0, B: 0 };
  const os = o.polozenie === 'srodek' ? o.srodek : pole.srodek;
  const W = { L: wskaznik(o.kawalki, 'L', os.L), B: wskaznik(o.kawalki, 'B', os.B) };
  const skladnik = (k: 'L' | 'B'): number => (W[k] > 0 ? (udzialMomentu(pole, k) * Math.abs(mimosrod[k]) * o.u) / W[k] : 0);
  const zMomentu = (o.polozenie === 'srodek' ? 1 : o.u / Math.max(o.zredukowany, 1e-9)) + skladnik('L') + skladnik('B');

  return { beta: Math.max(zTablicy, o.zredukowany > 1e-9 ? zMomentu : zTablicy), zTablicy, zMomentu, mimosrod, W };
}

export interface ZbrojenieNaPrzebicie {
  readonly fywdEf: number;
  readonly srMm: number;
  readonly pierwszyMm: number;
  readonly AswNaObwodMm2: number;
  readonly srednicaMm: number;
  readonly obwody: readonly { readonly aMm: number; readonly u: number; readonly ramion: number }[];
  readonly uOut: number;
  readonly aOut: number;
  readonly vRdcs: number;
}

export type PotrzebneZbrojenie =
  | { readonly rodzaj: 'niepotrzebne' }
  | { readonly rodzaj: 'dobrane'; readonly prety: ZbrojenieNaPrzebicie }
  | { readonly rodzaj: 'niewystarczy'; readonly powod: 'beton przy licu' | 'granica normy' | 'cienka plyta' | 'mala plyta' };

export interface DanePrzebicia {
  readonly pole: PoleObciazenia;
  readonly rzut: RzutPlyty;
  readonly sila: SilaPrzebijajaca;
  readonly beton: BetonPrzebicia;
  readonly h: number;
  readonly d: number;
  readonly ro: number;
  readonly fyk: number;
  readonly fywd: number;
}

export interface WynikPrzebicia {
  readonly dane: DanePrzebicia;
  readonly obwod: Obwod;
  readonly nosnosc: NosnoscBetonu;
  readonly moment: WplywMomentu;
  readonly czescSily: number;
  readonly vRd: number;
  readonly vEd: number;
  readonly vEd0: number;
  readonly przyLicu: number;
  readonly naObwodzie: number;
  readonly zbrojenie: PotrzebneZbrojenie;
  readonly wykorzystanie: number;
}

export const K_MAX = 1.5;

const NAJKROTSZY_OBWOD_M = 1e-3;

const NAJCIENSZA_ZE_ZBROJENIEM_MM = 200;

const DO_SKRAJNEGO = 1.5;

const ROZSTAW_WZDLUZ = 0.75;

const PIERWSZY = 0.5;

const ROZSTAW_W_POPRZEK = { wewnatrz: 1.5, naZewnatrz: 2 } as const;

const SREDNICE = [8, 10, 12, 14, 16, 20] as const;

const doPieciu = (v: number): number => Math.floor(v / 5) * 5;

const poleKola = (srednica: number): number => (Math.PI * srednica ** 2) / 4;

function odlegloscOObwodzie({ pole, rzut, d }: DanePrzebicia, uOut: number): number {
  const u = (a: number): number => obwodKrytyczny(pole, rzut, { a, d: d / 1e3 }).u;
  const krok = d / 2e3;
  let [blisko, daleko] = [(2 * d) / 1e3, (2 * d) / 1e3 + krok];

  for (let o = obwodKrytyczny(pole, rzut, { a: daleko, d: d / 1e3 }); o.u < uOut; o = obwodKrytyczny(pole, rzut, { a: daleko, d: d / 1e3 })) {
    if (o.uciekaZPlyty) return daleko;
    [blisko, daleko] = [daleko, daleko + krok];
  }

  for (let i = 0; i < 40; i++) {
    const a = (blisko + daleko) / 2;

    if (u(a) < uOut) blisko = a;
    else daleko = a;
  }

  return daleko;
}

export function potrzebneAswMm2({ d, fywd }: Pick<DanePrzebicia, 'd' | 'fywd'>, { vEd, vRdc, u1, srMm }: { readonly vEd: number; readonly vRdc: number; readonly u1: number; readonly srMm: number }): number {
  return ((vEd - 0.75 * vRdc) * u1 * 1e3 * srMm) / (1.5 * Math.min(fywd, 250 + 0.25 * d));
}

export const obwodBezPretow = ({ d }: Pick<DanePrzebicia, 'd'>, { VEd, beta, vRdc }: { readonly VEd: number; readonly beta: number; readonly vRdc: number }): number => (beta * Math.abs(VEd)) / (vRdc * d);

function dobierzZbrojenie(dane: DanePrzebicia, { vEd, beta, u1, vRdc }: { readonly vEd: number; readonly beta: number; readonly u1: number; readonly vRdc: number }): ZbrojenieNaPrzebicie {
  const { d, beton: { fck }, fyk, fywd, sila, pole, rzut } = dane;
  const fywdEf = Math.min(fywd, 250 + 0.25 * d);
  const [srMm, pierwszyMm] = [doPieciu(ROZSTAW_WZDLUZ * d), doPieciu(PIERWSZY * d)];
  const zNosnosci = potrzebneAswMm2(dane, { vEd, vRdc, u1, srMm });
  const uOut = obwodBezPretow(dane, { VEd: sila.VEd, beta, vRdc });
  const aOut = odlegloscOObwodzie(dane, uOut);
  const ile = Math.max(2, Math.ceil((aOut * 1e3 - DO_SKRAJNEGO * d - pierwszyMm) / srMm - 1e-9) + 1);

  const polozenia = Array.from({ length: ile }, (_, i) => {
    const aMm = pierwszyMm + i * srMm;
    const { u } = obwodKrytyczny(pole, rzut, { a: aMm / 1e3, d: d / 1e3 });
    const st = (aMm <= 2 * d ? ROZSTAW_W_POPRZEK.wewnatrz : ROZSTAW_W_POPRZEK.naZewnatrz) * d;

    return { aMm, u, st, najmniejRamion: Math.max(2, Math.ceil((u * 1e3) / st - 1e-9)) };
  });

  const naRamie = Math.max(...polozenia.map(({ najmniejRamion, st }) => Math.max(zNosnosci / najmniejRamion, (0.08 * Math.sqrt(fck) * srMm * st) / (1.5 * fyk))));
  const srednicaMm = SREDNICE.find((f) => poleKola(f) >= naRamie) ?? SREDNICE[SREDNICE.length - 1] ?? 20;
  const obwody = polozenia.map(({ aMm, u, najmniejRamion }) => ({ aMm, u, ramion: Math.max(najmniejRamion, Math.ceil(zNosnosci / poleKola(srednicaMm) - 1e-9)) }));
  const AswNaObwodMm2 = Math.min(...obwody.map(({ ramion }) => ramion)) * poleKola(srednicaMm);

  return { fywdEf, srMm, pierwszyMm, AswNaObwodMm2, srednicaMm, obwody, uOut, aOut, vRdcs: Math.min(K_MAX * vRdc, 0.75 * vRdc + (1.5 * d * AswNaObwodMm2 * fywdEf) / (srMm * u1 * 1e3 * d)) };
}

type BezZbrojenia = Omit<WynikPrzebicia, 'zbrojenie' | 'wykorzystanie'>;

const PODZIAL_ZASIEGU = 16;

export function naprezeniaPrzebicia(dane: DanePrzebicia): BezZbrojenia {
  const { pole, rzut, sila, beton, d } = dane;
  const [zasieg, nosnosc, V] = [(2 * d) / 1e3, nosnoscBetonu(beton, dane), Math.abs(sila.VEd)];

  const naObwodzie = (obwod: Obwod, czescSily: number): BezZbrojenia => {
    const moment = wplywMomentu(pole, obwod, sila);
    const naprezenie = (P: number, u: number): number => (P === 0 ? 0 : (moment.beta * P) / (u * d));
    const [vEd, vEd0, vRd] = [naprezenie(czescSily * V, obwod.u), naprezenie(V, obwod.przyLicu), (nosnosc.vRdc * zasieg) / obwod.a];

    return { dane, obwod, nosnosc, moment, czescSily, vRd, vEd, vEd0, przyLicu: vEd0 / nosnosc.vRdMax, naObwodzie: vEd / vRd };
  };

  const zwykly = obwodKrytyczny(pole, rzut, { a: zasieg, d: d / 1e3 });

  if (!zwykly.uciekaZPlyty) return naObwodzie(zwykly, 1);

  const blizsze = Array.from({ length: PODZIAL_ZASIEGU }, (_, i) => (zasieg * (i + 1)) / PODZIAL_ZASIEGU).flatMap((a) => {
    const obwod = obwodKrytyczny(pole, rzut, { a, d: d / 1e3, otworyDo: a });

    return obwod.u > NAJKROTSZY_OBWOD_M ? [naObwodzie(obwod, obwod.uciekaZPlyty ? czescPozaObwodem(pole, rzut, a) : 1)] : [];
  });

  const [pierwszy, ...reszta] = blizsze;

  return pierwszy ? reszta.reduce((naj, w) => (w.naObwodzie > naj.naObwodzie ? w : naj), pierwszy) : naObwodzie({ ...zwykly, u: zwykly.przyLicu }, 1);
}

export function przebicie(dane: DanePrzebicia): WynikPrzebicia {
  const wspolne = naprezeniaPrzebicia(dane);
  const { przyLicu, naObwodzie, vEd, moment, obwod, nosnosc } = wspolne;

  if (przyLicu > 1) return { ...wspolne, zbrojenie: { rodzaj: 'niewystarczy', powod: 'beton przy licu' }, wykorzystanie: Math.max(przyLicu, naObwodzie) };

  if (naObwodzie <= 1) return { ...wspolne, zbrojenie: { rodzaj: 'niepotrzebne' }, wykorzystanie: Math.max(przyLicu, naObwodzie) };

  if (dane.h < NAJCIENSZA_ZE_ZBROJENIEM_MM) return { ...wspolne, zbrojenie: { rodzaj: 'niewystarczy', powod: 'cienka plyta' }, wykorzystanie: naObwodzie };

  if (obwod.uciekaZPlyty || obwod.a < (2 * dane.d) / 1e3 - 1e-9) return { ...wspolne, zbrojenie: { rodzaj: 'niewystarczy', powod: 'mala plyta' }, wykorzystanie: naObwodzie };

  if (naObwodzie > K_MAX) return { ...wspolne, zbrojenie: { rodzaj: 'niewystarczy', powod: 'granica normy' }, wykorzystanie: naObwodzie / K_MAX };
  const prety = dobierzZbrojenie(dane, { vEd, beta: moment.beta, u1: obwod.u, vRdc: nosnosc.vRdc });

  return { ...wspolne, zbrojenie: { rodzaj: 'dobrane', prety }, wykorzystanie: Math.max(przyLicu, vEd / prety.vRdcs) };
}

export interface Skalowanie {
  readonly dH: (h: number) => { readonly d: number; readonly ro: number; readonly VEd: number };
  readonly granica?: number;
}

const KROK_GRUBOSCI_MM = 10;

const NAJGRUBSZA_MM = 3000;

const WZROST_GRUBOSCI = 1.4;

export function najcienszaWystarczajaca(odMm: number, wystarcza: (h: number) => boolean): number | null {
  const [najmniej, najwiecej] = [Math.ceil(odMm / KROK_GRUBOSCI_MM), NAJGRUBSZA_MM / KROK_GRUBOSCI_MM];
  const starcza = (krokow: number): boolean => wystarcza(krokow * KROK_GRUBOSCI_MM);
  let [zaMalo, proba] = [najmniej - 1, najmniej];

  while (!starcza(proba)) {
    if (proba >= najwiecej) return null;
    zaMalo = proba;
    proba = Math.min(najwiecej, Math.ceil(proba * WZROST_GRUBOSCI));
  }

  while (proba - zaMalo > 1) {
    const srodek = Math.floor((proba + zaMalo) / 2);

    if (starcza(srodek)) proba = srodek;
    else zaMalo = srodek;
  }

  return proba * KROK_GRUBOSCI_MM;
}

export const gruboscBezZbrojenia = (dane: DanePrzebicia, { dH, granica = 1 }: Skalowanie): number | null => najcienszaWystarczajaca(dane.h, (h) => {
  const { d, ro, VEd } = dH(h);
  const { przyLicu, naObwodzie } = naprezeniaPrzebicia({ ...dane, h, d, ro, sila: { ...dane.sila, VEd } });

  return Math.max(przyLicu, naObwodzie) <= granica;
});
