import type { MetodaMacierzowa } from '@strzemie/metody';
import { bezResztek } from '@strzemie/uklady';
import type { LiczbyMacierzy } from './stan.ts';

export interface ZapisMacierzy {
  wprost: boolean;
  przez: number;
  przedMacierza: string;
  jednostka: string;
  opis: string;
  wyraz: (v: number) => number;
}

export function zapisMacierzy({ porownawcza }: Pick<MetodaMacierzowa, 'porownawcza'>, liczby: LiczbyMacierzy, litery: string): ZapisMacierzy {
  const wprost = liczby === 'wprost';
  const przez = wprost ? 1 : porownawcza;

  return {
    wprost,
    przez,
    przedMacierza: wprost ? '' : `${litery}\\,`,
    jednostka: wprost ? '' : litery,
    opis: wprost ? 'Wartości macierzy są w kN/m, kN i kNm.' : `Wartości macierzy są podzielone przez ${litery}.`,
    wyraz: (v) => bezResztek(v, porownawcza) / przez,
  };
}
