import { wJednostce, type Czestosc, type JednostkaCzestosci } from '@strzemie/metody';
import { W4 } from './liczby.ts';

export const MIEJSCA_PO_PRZECINKU: Record<JednostkaCzestosci, number> = { 'obr/min': 0, 'rad/s': 2, Hz: 3 };

export function wZaokragleniu(pRadNaS: number, jednostka: JednostkaCzestosci): Czestosc {
  const dokladnosc = 10 ** MIEJSCA_PO_PRZECINKU[jednostka];

  return { jednostka, wartosc: Math.max(Math.round(wJednostce(pRadNaS, jednostka).wartosc * dokladnosc), 1) / dokladnosc };
}

export const zapisCzestosci = (pRadNaS: number, jednostka: JednostkaCzestosci): string => `${W4(wZaokragleniu(pRadNaS, jednostka).wartosc)} ${jednostka}`;

export const KROK_CZESTOSCI: Record<JednostkaCzestosci, number> = { 'obr/min': 10, 'rad/s': 1, Hz: 0.1 };
