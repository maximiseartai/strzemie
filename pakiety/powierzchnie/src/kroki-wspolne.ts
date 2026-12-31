import { Liczba, podstaw, wpisz, type Dane, type KrokRachunku, type Podstawione, type ZrodloLiczby } from '@strzemie/silnik';
import type { Plyta } from './schemat.ts';

export const NORMA = 'EC2-1-1:2008';

export const zNormy = (wartosc: number, punkt: string): Liczba => Liczba.zNormy(wartosc, { norma: NORMA, punkt });

export type Opis = Omit<KrokRachunku, 'podstawienie' | 'z' | 'nazwa'> & { readonly nazwa: string };

export const zapisany = (opis: Opis, zLiczbami: Podstawione): KrokRachunku => ({ ...opis, ...zLiczbami });

export interface ZKrokami {
  readonly kroki: KrokRachunku[];
}

export function dopisz({ kroki }: ZKrokami, opis: Opis, zLiczbami: Podstawione): Liczba {
  const krok = zapisany(opis, zLiczbami);
  kroki.push(krok);

  return Liczba.zKroku(krok);
}

export const wielkosciObciazen = ({ obciazenia, grubosc, materialy: { ciezar } }: Dane<Plyta>): ZrodloLiczby[] => [...obciazenia.map((o) => (o.rodzaj === 'sila' ? o.P : o.q)), grubosc, ciezar];

interface Porownanie {
  readonly ile: readonly [Liczba, Liczba];
  readonly granica: string;
  readonly opis: string;
  readonly punkt?: string;
}

export const wykorzystane = (r: ZKrokami, { ile, granica, opis, punkt = '6.4.3(2)' }: Porownanie): Liczba =>
  dopisz(r, { symbol: String.raw`\frac{${ile[0].krok?.symbol ?? 'v_{Ed}'}}{${granica}}`, nazwa: 'Wykorzystanie', opis, jednostka: '%', wynik: (100 * ile[0].wartosc) / ile[1].wartosc, punkt, wzor: String.raw`\frac{${ile[0].krok?.symbol ?? 'v_{Ed}'}}{${granica}} \cdot 100` }, podstaw`\frac{${wpisz(ile[0], 3)}}{${wpisz(ile[1], 3)}} \cdot 100`);
