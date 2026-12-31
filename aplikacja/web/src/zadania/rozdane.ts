import { jestPolami, type Json } from '@strzemie/edycja/json';
import { LIMITY, type Zadanie } from '@strzemie/zadania';

type CzescZadania = Zadanie | Zadanie[keyof Zadanie] | number;

export type DoPorownania = CzescZadania | readonly CzescZadania[];

export const zapisBezKolejnosciPol = (tresc: DoPorownania): string =>
  JSON.stringify(tresc, (_klucz: string, wartosc: Json) => (jestPolami(wartosc) ? Object.fromEntries(Object.entries(wartosc).toSorted(([a], [b]) => (a < b ? -1 : 1))) : wartosc));

const wyznaczaNumery = ({ wzor, parametry, dane, dopuszczalne, ziarno }: Zadanie): string => zapisBezKolejnosciPol([wzor, parametry, dane, dopuszczalne, ziarno]);

export const zInnymiNumerami = (rozdane: readonly Zadanie[], zadanie: Zadanie): Zadanie[] => rozdane.filter((r) => r !== zadanie && wyznaczaNumery(r) !== wyznaczaNumery(zadanie));

export const dopiszRozdane = (dotad: readonly Zadanie[], nowe: readonly Zadanie[]): readonly Zadanie[] =>
  nowe.reduce<readonly Zadanie[]>((razem, zadanie) => [...zInnymiNumerami(razem, zadanie), zadanie], dotad).slice(-LIMITY.rozdan);

export const teSameRozdane = (a: readonly Zadanie[], b: readonly Zadanie[]): boolean => a.length === b.length && a.every((zadanie) => zInnymiNumerami(b, zadanie).length === b.length - 1);
