import { dokument, jestPowierzchnia, jestTeczka, jestUkladem } from '../stan/dokument.ts';
import { idTakzeBezHttps } from './nowe-id.ts';

export interface Praca {
  readonly id: string;
  readonly odciski: readonly string[];
}

const NAJWIECEJ_ODCISKOW = 50;

const prace = new Map<string, Praca>();

function kluczSesjiWSwoimStanie(): string {
  const { tresc, sesja } = dokument();
  const stan = jestPowierzchnia(tresc) ? 'powierzchnia' : jestTeczka(tresc) ? 'teczka' : jestUkladem(tresc) ? 'uklad' : 'belka';

  return `${stan} ${sesja}`;
}

export function praca(): Praca {
  const klucz = kluczSesjiWSwoimStanie();
  const jest = prace.get(klucz) ?? { id: idTakzeBezHttps(), odciski: [] };
  prace.set(klucz, jest);

  return jest;
}

export const wrocDoPracy = (p: Praca): void => void prace.set(kluczSesjiWSwoimStanie(), p);

export function zapamietajOdcisk(odcisk: string): Praca {
  const { id, odciski } = praca();
  const po = { id, odciski: [...odciski.filter((o) => o !== odcisk), odcisk].slice(-NAJWIECEJ_ODCISKOW) };
  wrocDoPracy(po);

  return po;
}
