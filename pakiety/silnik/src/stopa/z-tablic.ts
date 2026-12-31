import { CIEZAR_WODY } from './podloze.ts';
import { klucze } from '../krotki.ts';

import { GRUNTY, RODZAJE_GRUNTU, type RodzajGruntu, type WarstwaGruntu } from './profil.ts';

type GrupaSpoistych = 'A' | 'B' | 'C' | 'D';

type Wilgotnosc = 'maloWilgotny' | 'wilgotny' | 'mokry';

export const KONSOLIDACJA: Readonly<Record<GrupaSpoistych, string>> = {
  A: 'A, morenowy skonsolidowany', B: 'B, inny skonsolidowany', C: 'C, inny nieskonsolidowany', D: 'D, ił',
};

export const WILGOTNOSC: Readonly<Record<Wilgotnosc, string>> = { maloWilgotny: 'Mało wilgotny', wilgotny: 'Wilgotny', mokry: 'Mokry' };

export const Z_TABLIC = { punkt: 'PN-81/B-03020, tabl. 1 do 3, rys. 3 do 7', punktGestosci: 'PN-81/B-03020, tabl. 1 i 2', punktKata: 'PN-81/B-03020, rys. 3 i 4', punktSpojnosci: 'PN-81/B-03020, rys. 5', punktModulu: 'PN-81/B-03020, rys. 6 i 7', punktWtornego: 'PN-81/B-03020, tabl. 3' } as const;

type Zestawienie = readonly (readonly [w: number, ro: number])[];

interface Sypki {
  readonly gestosc: Readonly<Record<Wilgotnosc, Zestawienie>>;
  readonly fi: readonly [number, number];
  readonly M0: readonly number[];
  readonly beta: number;
  readonly ni: number;
  readonly delta: number;
}

const ZWIRY: Sypki = {
  gestosc: { maloWilgotny: [[3, 1.85], [4, 1.75], [5, 1.7]], wilgotny: [[10, 2], [12, 1.9], [15, 1.85]], mokry: [[14, 2.1], [18, 2.05], [23, 2]] },
  fi: [36.2, 42.1], M0: [99.5, 117, 135.5, 154.5, 175.5, 196, 219, 243, 269], beta: 1, ni: 0.2, delta: 0.9,
};

const PIASKI: Sypki = {
  gestosc: { maloWilgotny: [[4, 1.8], [5, 1.7], [6, 1.65]], wilgotny: [[12, 1.9], [14, 1.85], [16, 1.8]], mokry: [[18, 2.05], [22, 2], [25, 1.95]] },
  fi: [30.9, 36.1], M0: [54.5, 67.5, 81.5, 96.5, 112.5, 130.5, 151, 175.5, 206], beta: 0.9, ni: 0.25, delta: 0.83,
};

const PIASKI_DROBNE: Sypki = {
  gestosc: { maloWilgotny: [[5, 1.7], [6, 1.65], [7, 1.6]], wilgotny: [[14, 1.85], [16, 1.75], [19, 1.7]], mokry: [[22, 2], [24, 1.9], [28, 1.85]] },
  fi: [28.9, 33], M0: [35.5, 43.5, 52.5, 62.5, 73.5, 86.5, 101.5, 119, 142], beta: 0.8, ni: 0.3, delta: 0.74,
};

const SYPKIE: Partial<Record<RodzajGruntu, Sypki>> = { zwir: ZWIRY, pospolka: ZWIRY, piasekGruby: PIASKI, piasekSredni: PIASKI, piasekDrobny: PIASKI_DROBNE, piasekPylasty: PIASKI_DROBNE };

const RO_SYPKICH = 2.65;

const SPOISTE: Partial<Record<RodzajGruntu, { readonly ros: number; readonly gestosc: Zestawienie }>> = {
  zwirGliniasty: { ros: 2.65, gestosc: [[6, 2.25], [9, 2.2], [15, 2.1], [18, 2.05]] },
  pospolkaGliniasta: { ros: 2.65, gestosc: [[6, 2.25], [9, 2.2], [15, 2.1], [18, 2.05]] },
  piasekGliniasty: { ros: 2.65, gestosc: [[10, 2.2], [13, 2.15], [16, 2.1], [19, 2.05]] },
  pylPiaszczysty: { ros: 2.66, gestosc: [[14, 2.15], [18, 2.1], [20, 2.05], [22, 2]] },
  pyl: { ros: 2.67, gestosc: [[18, 2.1], [22, 2.05], [24, 2], [26, 1.95]] },
  glinaPiaszczysta: { ros: 2.67, gestosc: [[9, 2.25], [12, 2.2], [17, 2.1], [24, 2]] },
  glina: { ros: 2.67, gestosc: [[13, 2.2], [16, 2.15], [21, 2.05], [27, 1.95]] },
  glinaPylasta: { ros: 2.68, gestosc: [[17, 2.15], [20, 2.1], [25, 2], [32, 1.9]] },
  glinaPiaszczystaZwiezla: { ros: 2.68, gestosc: [[11, 2.25], [14, 2.15], [20, 2.05], [30, 1.95]] },
  glinaZwiezla: { ros: 2.69, gestosc: [[15, 2.2], [18, 2.1], [24, 2], [35, 1.9]] },
  glinaPylastaZwiezla: { ros: 2.71, gestosc: [[18, 2.15], [22, 2], [28, 1.9], [42, 1.8]] },
  ilPiaszczysty: { ros: 2.7, gestosc: [[14, 2.2], [18, 2.1], [25, 1.95], [40, 1.8]] },
  il: { ros: 2.72, gestosc: [[19, 2.15], [27, 2], [34, 1.85], [50, 1.75]] },
  ilPylasty: { ros: 2.75, gestosc: [[25, 2.05], [33, 1.9], [42, 1.8], [50, 1.7]] },
};

interface Grupa {
  readonly fi: readonly [number, number];
  readonly c: readonly number[];
  readonly M0: readonly number[];
  readonly beta: number;
  readonly ni: number;
  readonly delta: number;
}

const GRUPY: Readonly<Record<GrupaSpoistych, Grupa>> = {
  A: { fi: [25, 12], c: [50, 47.2, 44.4, 41.8, 39.4, 37.1, 34.9, 32.9, 31, 29.2, 27.4, 25.8, 24.2, 22.8, 21.4, 20], M0: [81.5, 69.5, 59.6, 51.7, 45.3, 40.1, 35.7, 31.8, 28.4, 25.4, 22.7, 20.4, 18.5, 16.7, 15.3, 13.9], beta: 0.9, ni: 0.25, delta: 0.83 },
  B: { fi: [22, 8], c: [40, 37.7, 35.4, 33.3, 31.3, 29.5, 27.7, 26.1, 24.5, 23.1, 21.6, 20.2, 18.9, 17.6, 16.4, 15], M0: [64.6, 54.9, 47.4, 41.6, 36.8, 32.8, 29.4, 26.3, 23.7, 21.4, 19.4, 17.6, 16, 14.6, 13.2, 12.1], beta: 0.75, ni: 0.29, delta: 0.76 },
  C: { fi: [18, 6], c: [30, 24.9, 21.3, 18.6, 16.5, 14.8, 13.2, 11.8, 10.6, 9.6, 8.7, 7.9, 7.2, 6.5, 5.9, 5], M0: [47.9, 42, 37, 32.7, 29, 25.8, 23, 20.7, 18.7, 16.9, 15.4, 14, 12.8, 11.7, 10.7, 9.8], beta: 0.6, ni: 0.32, delta: 0.7 },
  D: { fi: [13, 3], c: [60, 57, 54.2, 51.5, 48.9, 46.4, 43.9, 41.5, 39.3, 37, 34.9, 32.8, 30.9, 28.9, 27.1, 25], M0: [40.3, 35.4, 31.2, 27.4, 24.1, 21.4, 19, 17, 15.3, 13.8, 12.4, 11.2, 10.1, 9.1, 8.2, 7.3], beta: 0.8, ni: 0.37, delta: 0.565 },
};

const ZAGESZCZENIE = { od: 0.2, dokad: 1 } as const;

const PLASTYCZNOSC = { od: 0, dokad: 0.75 } as const;

const SETNE = 100;

const stanyCoSetna = ({ od, dokad }: { readonly od: number; readonly dokad: number }): number[] => {
  const pierwszy = Math.round(od * SETNE);

  return Array.from({ length: Math.round(dokad * SETNE) - pierwszy + 1 }, (_, i) => (pierwszy + i) / SETNE);
};

export const STANY_OD_NAJSLABSZEGO = { sypki: stanyCoSetna(ZAGESZCZENIE), spoisty: stanyCoSetna(PLASTYCZNOSC).toReversed() } as const;

const PROG_ZAGESZCZENIA = [0.67, 0.33] as const;

const PROG_PLASTYCZNOSCI = [0, 0.25, 0.5] as const;

export interface CechaGruntu {
  readonly rodzaj: RodzajGruntu;
  readonly stan: number;
  readonly konsolidacja?: GrupaSpoistych;
  readonly wilgotnosc?: Wilgotnosc;
}

type Odczytywana = 'ciezar' | 'ciezarPodWoda' | 'fi' | 'c' | 'M0' | 'M';

export interface ParametryZTablic extends Readonly<Record<Odczytywana, number>> {
  readonly w: number;
  readonly ro: number;
  readonly ros: number;
  readonly wPodWoda: number;
  readonly roPodWoda: number;
  readonly beta: number;
  readonly ni: number;
  readonly delta: number;
}

const doDziesiatych = (v: number): number => Math.round(v * 10) / 10;

function zWykresu(punkty: readonly number[], { od, dokad }: { readonly od: number; readonly dokad: number }, stan: number): number {
  const miejsce = (Math.max(od, stan) - od) / ((dokad - od) / (punkty.length - 1));
  const i = Math.min(punkty.length - 2, Math.floor(miejsce + 1e-9));

  return punkty[i]! + (miejsce - i) * (punkty[i + 1]! - punkty[i]!);
}

function zGestosci(gestosc: readonly [number, number], podWoda: readonly [number, number], ros: number) {
  const [w, ro] = gestosc;
  const [wPodWoda, roPodWoda] = podWoda;
  const szkielet = roPodWoda / (1 + wPodWoda / 100);

  return { w, ro, ros, wPodWoda, roPodWoda, ciezar: doDziesiatych(ro * CIEZAR_WODY), ciezarPodWoda: doDziesiatych((szkielet / ros) * (ros - 1) * CIEZAR_WODY) };
}

export const domyslnaGrupa = (rodzaj: RodzajGruntu): GrupaSpoistych => (GRUNTY[rodzaj].grupa === 'ilasty' ? 'D' : 'C');

export function parametryZTablic({ rodzaj, stan, konsolidacja = domyslnaGrupa(rodzaj), wilgotnosc = 'wilgotny' }: CechaGruntu): ParametryZTablic | null {
  const [sypki, spoisty] = [SYPKIE[rodzaj], SPOISTE[rodzaj]];

  if (sypki && stan >= ZAGESZCZENIE.od && stan <= ZAGESZCZENIE.dokad) {
    const kolumna = PROG_ZAGESZCZENIA.filter((prog) => stan <= prog).length;
    const { beta, ni, delta } = sypki;
    const M0 = zWykresu(sypki.M0, ZAGESZCZENIE, stan);

    return { ...zGestosci(sypki.gestosc[wilgotnosc][kolumna]!, sypki.gestosc.mokry[kolumna]!, RO_SYPKICH), fi: doDziesiatych(zWykresu(sypki.fi, ZAGESZCZENIE, stan)), c: 0, M0: doDziesiatych(M0), M: doDziesiatych(M0 / beta), beta, ni, delta };
  }

  if (spoisty && stan <= PLASTYCZNOSC.dokad) {
    const kolumna = PROG_PLASTYCZNOSCI.filter((prog) => stan > prog).length;
    const { fi, c, M0: modul, beta, ni, delta } = GRUPY[konsolidacja];
    const M0 = zWykresu(modul, PLASTYCZNOSC, stan);

    return { ...zGestosci(spoisty.gestosc[kolumna]!, spoisty.gestosc[kolumna]!, spoisty.ros), fi: doDziesiatych(zWykresu(fi, PLASTYCZNOSC, stan)), c: doDziesiatych(zWykresu(c, PLASTYCZNOSC, stan)), M0: doDziesiatych(M0), M: doDziesiatych(M0 / beta), beta, ni, delta };
  }

  return null;
}

export const maTablice = (rodzaj: RodzajGruntu): boolean => SYPKIE[rodzaj] !== undefined || SPOISTE[rodzaj] !== undefined;

const GRUPY_NIEILASTYCH = ['A', 'B', 'C'] as const satisfies readonly GrupaSpoistych[];

export const CECHY_Z_TABLIC: readonly Omit<CechaGruntu, 'stan'>[] = RODZAJE_GRUNTU.flatMap((rodzaj): Omit<CechaGruntu, 'stan'>[] => {
  if (SYPKIE[rodzaj]) return klucze(WILGOTNOSC).map((wilgotnosc) => ({ rodzaj, wilgotnosc }));

  if (!SPOISTE[rodzaj]) return [];

  return (GRUNTY[rodzaj].grupa === 'ilasty' ? (['D'] as const) : GRUPY_NIEILASTYCH).map((konsolidacja) => ({ rodzaj, konsolidacja }));
});

const LICZONE: readonly Odczytywana[] = ['ciezar', 'ciezarPodWoda', 'fi', 'c', 'M0', 'M'];

export function zTablic(warstwa: WarstwaGruntu): ParametryZTablic | null {
  if (warstwa.stan === undefined) return null;

  const { rodzaj, stan, konsolidacja, wilgotnosc } = warstwa;
  const odczytane = parametryZTablic({ rodzaj, stan, ...(konsolidacja && { konsolidacja }), ...(wilgotnosc && { wilgotnosc }) });

  return odczytane !== null && LICZONE.every((klucz) => warstwa[klucz] === odczytane[klucz]) ? odczytane : null;
}

export function odczytajZTablic(warstwa: WarstwaGruntu): WarstwaGruntu {
  if (warstwa.stan === undefined) return warstwa;

  const { rodzaj, stan, konsolidacja, wilgotnosc } = warstwa;
  const odczytane = parametryZTablic({ rodzaj, stan, ...(konsolidacja && { konsolidacja }), ...(wilgotnosc && { wilgotnosc }) });

  return odczytane === null ? warstwa : { ...warstwa, ...Object.fromEntries(LICZONE.map((klucz) => [klucz, odczytane[klucz]])) };
}

export function nazwaStanu({ rodzaj, stan }: Pick<WarstwaGruntu, 'rodzaj' | 'stan'>): string | null {
  if (stan === undefined) return null;

  if (SYPKIE[rodzaj]) return ['zagęszczony', 'średnio zagęszczony', 'luźny'][PROG_ZAGESZCZENIA.filter((prog) => stan <= prog).length]!;

  if (SPOISTE[rodzaj]) return ['półzwarty', 'twardoplastyczny', 'plastyczny', 'miękkoplastyczny'][PROG_PLASTYCZNOSCI.filter((prog) => stan > prog).length]!;

  return null;
}
