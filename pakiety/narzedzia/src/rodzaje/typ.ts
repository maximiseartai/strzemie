import type { Projekt, WynikAnalizy } from '@strzemie/silnik';
import type { Liczba, Rachunek } from '../wspolne.ts';
import type { Surowe } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';

export interface Czesc {
  id: string;
  co: string;
}

export interface Belka {
  projekt: Projekt;
  wynik: WynikAnalizy;
}

export interface Edytor<D> {
  co: string;
  dane(d: D): Record<string, unknown>;
  pola?(d: D): Record<string, unknown>;
  czesci(d: D): Czesc[];
  rachunek(d: D): Rachunek;
  liczby?(d: D): Liczba[];
  ustaw(d: D, kroki: readonly string[], wartosc: unknown, gdzie: string): D | Surowe;
  dodaj(d: D, rodzaj: string, dane: Record<string, unknown>): { d: D; id: string };
  usun(d: D, id: string): D;
  popraw?(d: D, nr: number): D;
  belka?(d: D): Belka;
}

export const nieDodaje = (co: string, umie: readonly string[]) => (rodzaj: string): never => {
  throw new BladNarzedzia(`${co} nie przyjmuje „${rodzaj}”. ${umie.length > 0 ? `Można dodać: ${umie.join(', ')}.` : 'Nic się do tego nie dodaje, ustawia się tylko pola.'}`);
};

export const jakoLiczba = (v: unknown, gdzie: string): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new BladNarzedzia(`„${gdzie}” musi być liczbą.`);

  return v;
};

export const jakoTekst = <T extends string>(v: unknown, gdzie: string, dozwolone: readonly T[]): T => {
  const t = dozwolone.find((d) => d === v);

  if (t === undefined) throw new BladNarzedzia(`„${gdzie}” musi być jednym z: ${dozwolone.join(', ')}.`);

  return t;
};
