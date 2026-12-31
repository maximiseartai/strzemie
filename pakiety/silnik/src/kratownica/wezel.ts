import { PARAMETRY_LICZONE } from '../dane/parametry-krajowe.ts';

export type RodzajWezla = 'CCC' | 'CCT' | 'CTT';

export interface BetonKratownicy {
  readonly fck: number;
  readonly fcd: number;
}

interface OpisWezla {
  readonly symbol: string;
  readonly k: number;
  readonly wzor: string;
  readonly opis: string;
}

export const WEZLY: Readonly<Record<RodzajWezla, OpisWezla>> = {
  CCC: { symbol: 'k_1', k: PARAMETRY_LICZONE.wezelSciskany.polska, wzor: '(6.60)', opis: 'W węźle spotykają się same krzyżulce.' },
  CCT: { symbol: 'k_2', k: PARAMETRY_LICZONE.wezelZeSciagiem.polska, wzor: '(6.61)', opis: 'W węźle kotwi się ściąg w jednym kierunku.' },
  CTT: { symbol: 'k_3', k: PARAMETRY_LICZONE.wezelZeSciagami.polska, wzor: '(6.62)', opis: 'W węźle kotwią się ściągi w dwóch kierunkach.' },
};

export const niPrim = (fck: number): number => 1 - fck / PARAMETRY_LICZONE.niPrim.polska;

export const wytrzymaloscWezla = (rodzaj: RodzajWezla, { fck, fcd }: BetonKratownicy): number => WEZLY[rodzaj].k * niPrim(fck) * fcd;
