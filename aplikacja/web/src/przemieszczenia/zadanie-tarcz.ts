import { obciazenieStartowe, SCHEMATY_TARCZ, type ObciazenieTarczy, type SchematTarcz } from '@strzemie/metody';
import { wymagane } from '@strzemie/silnik/wspolne';

export interface ZadanieTarcz {
  nr: number;
  odstepyPoziomoM: readonly number[];
  odstepyPionowoM: readonly number[];
  obciazenia: readonly ObciazenieTarczy[];
}

export const schematNr = (nr: number): SchematTarcz => wymagane(SCHEMATY_TARCZ[nr], `schemat ${nr + 1}`);

export const zadanieTarcz = (nr: number): ZadanieTarcz => {
  const schemat = schematNr(nr);

  return { nr, odstepyPoziomoM: schemat.odstepyPoziomoM, odstepyPionowoM: schemat.odstepyPionowoM, obciazenia: obciazenieStartowe(schemat) };
};
