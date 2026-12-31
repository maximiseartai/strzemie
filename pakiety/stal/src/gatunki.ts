import type { StalKonstrukcyjna } from '@strzemie/silnik/wspolne';

export type GatunekStali = StalKonstrukcyjna['gatunek'];

export const E_MPA = 210_000;

export const G_MPA = 81_000;

export const ALFA_T_STALI = 1.2e-5;

export const CIEZAR_STALI_KNM3 = 78.5;

export const GAMMA_M0 = 1;

export const GAMMA_M1 = 1;

interface GranicaPlastycznosci {
  do40mm: number;
  do80mm: number;
}

const TABLICA_3_1 = {
  S235: { do40mm: 235, do80mm: 215 },
  S275: { do40mm: 275, do80mm: 255 },
  S355: { do40mm: 355, do80mm: 335 },
  S420: { do40mm: 420, do80mm: 390 },
  S460: { do40mm: 460, do80mm: 430 },
} as const satisfies Record<GatunekStali, GranicaPlastycznosci>;

export const granicaPlastycznosci = (gatunek: GatunekStali, najgrubszaSciankaMm: number): number =>
  (najgrubszaSciankaMm <= 40 ? TABLICA_3_1[gatunek].do40mm : TABLICA_3_1[gatunek].do80mm);
