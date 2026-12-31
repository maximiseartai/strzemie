import { obciazenieStartowe, SCHEMATY_TARCZ, type ObciazenieTarczy } from '@strzemie/metody';

export interface ZadanieTarcz {
  nr: number;
  odstepyPoziomoM: readonly number[];
  odstepyPionowoM: readonly number[];
  obciazenia: readonly ObciazenieTarczy[];
}

export const zadanieTarcz = (nr: number): ZadanieTarcz => {
  const schemat = SCHEMATY_TARCZ[nr]!;

  return { nr, odstepyPoziomoM: schemat.odstepyPoziomoM, odstepyPionowoM: schemat.odstepyPionowoM, obciazenia: obciazenieStartowe(schemat) };
};
