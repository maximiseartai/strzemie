import type { RodzajMaterialu } from '@strzemie/silnik';
import { ALFA_T_STALI, CIEZAR_STALI_KNM3, E_MPA, G_MPA } from '@strzemie/stal';
import type { Material, Pret, Uklad } from './schemat.ts';

type ZMaterialami = Pick<Uklad, 'materialy'>;

type ZMaterialem = Pick<Pret, 'material'>;

const NAJSZTYWNIEJSZY_BETON = 60_000;

export type Pekanie = 'peka' | 'niePeka' | 'niewiadomo';

export const STAL = { id: 'stal', rodzaj: 'wlasny', nazwa: 'Stal', E: E_MPA, G: G_MPA, alfaT: ALFA_T_STALI, ciezar: CIEZAR_STALI_KNM3 } as const satisfies Material;

const tyleSamo = (a: number | undefined, b: number): boolean => a !== undefined && Math.abs(a / b - 1) < 1e-6;

const jestStala = (m: Extract<Material, { rodzaj: 'wlasny' }>): boolean => tyleSamo(m.E, STAL.E) && tyleSamo(m.G, STAL.G) && tyleSamo(m.ciezar, STAL.ciezar);

function rodzajMaterialu(m: Material): RodzajMaterialu | null {
  switch (m.rodzaj) {
    case 'beton': return 'zelbet';
    case 'wlasny': return jestStala(m) ? 'stal' : null;
    default: return m satisfies never;
  }
}

const PEKANIE = { zelbet: 'peka', stal: 'niePeka', drewno: 'niePeka' } as const satisfies Record<RodzajMaterialu, Pekanie>;

const materialPreta = ({ materialy }: ZMaterialami, { material }: ZMaterialem): Material | undefined => materialy.find((m) => m.id === material);

export function rodzajMaterialuPreta(u: ZMaterialami, p: ZMaterialem): RodzajMaterialu | null {
  const m = materialPreta(u, p);

  return m ? rodzajMaterialu(m) : null;
}

export function pekaniePreta(u: ZMaterialami, p: ZMaterialem): Pekanie {
  const m = materialPreta(u, p);

  if (m === undefined) return 'niewiadomo';

  if (m.rodzaj === 'wlasny') return m.E > NAJSZTYWNIEJSZY_BETON ? 'niePeka' : 'niewiadomo';

  return PEKANIE.zelbet;
}

export const jestZBetonu = (u: ZMaterialami, p: ZMaterialem): boolean => rodzajMaterialuPreta(u, p) === 'zelbet';

export const materialyPretow = (u: Pick<Uklad, 'materialy' | 'prety'>): ReadonlySet<RodzajMaterialu> => new Set(u.prety.flatMap((p) => rodzajMaterialuPreta(u, p) ?? []));

export const maBeton = (u: Pick<Uklad, 'materialy' | 'prety'>): boolean => materialyPretow(u).has('zelbet');
