import type { Beton, Stal } from '../materialy.ts';
import type { IdNormy } from '../normy.ts';

export interface Zelbet {
  rodzaj: 'zelbet';
  beton: Beton;
  stal: Stal;
}

export const GATUNKI_KONSTRUKCYJNE = ['S235', 'S275', 'S355', 'S420', 'S460'] as const;

export interface StalKonstrukcyjna {
  rodzaj: 'stal';
  gatunek: (typeof GATUNKI_KONSTRUKCYJNE)[number];
}

export interface Drewno {
  rodzaj: 'drewno';
  klasa: string;
  klasaUzytkowania: 1 | 2 | 3;
}

export type MaterialElementu = Zelbet | StalKonstrukcyjna | Drewno;

export type RodzajMaterialu = MaterialElementu['rodzaj'];

export const NORMA_MATERIALU = {
  zelbet: 'EC2-1-1:2008',
  stal: 'EC3-1-1:2006',
  drewno: 'EC5-1-1:2010',
} as const satisfies Record<RodzajMaterialu, IdNormy>;
