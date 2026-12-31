import type { Material, Pret, Uklad } from './schemat.ts';

const NAJSZTYWNIEJSZY_BETON = 60_000;

export type Pekanie = 'peka' | 'niePeka' | 'niewiadomo';

const pekanieMaterialu = (m: Material | undefined): Pekanie =>
  (m === undefined ? 'niewiadomo' : m.rodzaj === 'beton' ? 'peka' : m.E > NAJSZTYWNIEJSZY_BETON ? 'niePeka' : 'niewiadomo');

export const pekaniePreta = ({ materialy }: Pick<Uklad, 'materialy'>, { material }: Pick<Pret, 'material'>): Pekanie => pekanieMaterialu(materialy.find((m) => m.id === material));

export const jestZBetonu = ({ materialy }: Pick<Uklad, 'materialy'>, { material }: Pick<Pret, 'material'>): boolean => materialy.find((m) => m.id === material)?.rodzaj === 'beton';

export const maBeton = (u: Pick<Uklad, 'materialy' | 'prety'>): boolean => u.prety.some((p) => jestZBetonu(u, p));
