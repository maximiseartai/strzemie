import type { RodzajMaterialu } from '@strzemie/silnik';
import type { Material, Pret, Uklad } from './schemat.ts';

type ZMaterialami = Pick<Uklad, 'materialy'>;

type ZMaterialem = Pick<Pret, 'material'>;

const NAJSZTYWNIEJSZY_BETON = 60_000;

export type Pekanie = 'peka' | 'niePeka' | 'niewiadomo';

const MATERIAL_W_STATYCE = { beton: 'zelbet', wlasny: null } as const satisfies Record<Material['rodzaj'], RodzajMaterialu | null>;

const PEKANIE = { zelbet: 'peka', stal: 'niePeka', drewno: 'niePeka' } as const satisfies Record<RodzajMaterialu, Pekanie>;

const materialPreta = ({ materialy }: ZMaterialami, { material }: ZMaterialem): Material | undefined => materialy.find((m) => m.id === material);

export function rodzajMaterialuPreta(u: ZMaterialami, p: ZMaterialem): RodzajMaterialu | null {
  const m = materialPreta(u, p);

  return m ? MATERIAL_W_STATYCE[m.rodzaj] : null;
}

export function pekaniePreta(u: ZMaterialami, p: ZMaterialem): Pekanie {
  const m = materialPreta(u, p);

  if (m === undefined) return 'niewiadomo';

  if (m.rodzaj === 'wlasny') return m.E > NAJSZTYWNIEJSZY_BETON ? 'niePeka' : 'niewiadomo';

  return PEKANIE[MATERIAL_W_STATYCE[m.rodzaj]];
}

export const jestZBetonu = (u: ZMaterialami, p: ZMaterialem): boolean => rodzajMaterialuPreta(u, p) === 'zelbet';

export const materialyPretow = (u: Pick<Uklad, 'materialy' | 'prety'>): ReadonlySet<RodzajMaterialu> => new Set(u.prety.flatMap((p) => rodzajMaterialuPreta(u, p) ?? []));

export const maBeton = (u: Pick<Uklad, 'materialy' | 'prety'>): boolean => materialyPretow(u).has('zelbet');
