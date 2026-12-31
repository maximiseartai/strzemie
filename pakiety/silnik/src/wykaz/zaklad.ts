import { DLUGOSC_HANDLOWA } from '../sgn/zaklady.ts';
import { dlugoscZakotwienia, type MaterialyZakotwienia } from '../sgn/zakotwienie.ts';
import { wGore10 } from './ksztalt.ts';

export const DLUGOSC_HANDLOWA_MM = DLUGOSC_HANDLOWA * 1000;

export interface ZakotwieniePelne {
  readonly lbd: number;
  readonly zaklad: number;
}

export function zakotwieniePelne({ beton, stal, parametry }: Pick<MaterialyZakotwienia, 'beton' | 'stal'> & MaterialyZakotwienia['projekt'], srednica: number): ZakotwieniePelne {
  const { lbd, l0 } = dlugoscZakotwienia({ beton, stal, projekt: { parametry } }, srednica, { przyczepnosc: 'dobra' });

  return { lbd, zaklad: wGore10(l0) };
}
