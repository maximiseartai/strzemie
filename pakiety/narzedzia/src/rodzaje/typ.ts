import { jestLiczba, jestTekstem, type Json, type PolaJson } from '@strzemie/edycja/json';
import type { Krok, Projekt, WynikAnalizy } from '@strzemie/silnik';
import { z } from 'zod';
import type { Liczba, Rachunek } from '../wspolne.ts';
import type { Surowe } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';

export interface Czesc {
  id: string;
  co: string;
}

export interface Belka {
  projekt: Projekt;
  wynik: WynikAnalizy;
}

const zIdCzesci = z.string().min(1).brand<'część'>();

export type IdCzesci = z.output<typeof zIdCzesci>;

export interface Dodane<D> {
  readonly d: D;
  readonly id: IdCzesci;
}

export const dodana = <D>(d: D, id: string): Dodane<D> => ({ d, id: zIdCzesci.parse(id) });

export interface Statecznosc {
  readonly liczby: Liczba[];
  readonly zdania: string[];
  readonly kroki?: readonly Krok[];
}

export interface Edytor<D> {
  co: string;
  dane(d: D): PolaJson;
  pola?(d: D): PolaJson;
  czesci(d: D): Czesc[];
  rachunek(d: D): Rachunek;
  liczby?(d: D): Liczba[];
  ustaw(d: D, kroki: readonly string[], wartosc: Json, gdzie: string): D | Surowe;
  dodaj(d: D, rodzaj: string, dane: PolaJson): Dodane<D>;
  usun(d: D, id: string): D;
  popraw?(d: D, nr: number): D;
  belka?(d: D): Belka;
  sily?(d: D, x: number | undefined): Liczba[] | null;
  statecznosc?(d: D): Statecznosc;
}

export const nieDodaje = (co: string, umie: readonly string[]) => (rodzaj: string): never => {
  throw new BladNarzedzia(zdanie`${cudze(co)} nie przyjmuje ${cudze(rodzaj)}. ${umie.length > 0 ? zdanie`Można dodać: ${idy(umie)}.` : 'Nic się do tego nie dodaje, ustawia się tylko pola.'}`);
};

export const jakoLiczba = (v: Json, gdzie: string): number => {
  if (!jestLiczba(v)) throw new BladNarzedzia(zdanie`${cudze(gdzie)} musi być liczbą.`);

  return v;
};

export const jakoNapis = (v: Json, gdzie: string): string => {
  if (jestTekstem(v)) return v;

  if (jestLiczba(v)) return String(v);
  throw new BladNarzedzia(zdanie`${cudze(gdzie)} musi być tekstem.`);
};

export const jakoTekst = <T extends string>(v: Json, gdzie: string, dozwolone: readonly T[]): T => {
  const t = dozwolone.find((d) => d === v);

  if (t === undefined) throw new BladNarzedzia(zdanie`${cudze(gdzie)} musi być jednym z: ${idy(dozwolone)}.`);

  return t;
};
