import { NAJWIECEJ_PRZODKOW, type Pochodzenie } from '@strzemie/dokumenty';
import { dokument, jestPowierzchnia, jestTeczka, jestUkladem, type Tresc } from '../stan/dokument.ts';
import { idTakzeBezHttps } from './nowe-id.ts';

export interface Praca extends Pochodzenie {
  readonly id: string;
}

interface OstemplowanaPraca {
  readonly praca: Praca;
  readonly tresc: Tresc;
}

const OSTATNIE_PRACE = 8;

const prace = new Map<string, OstemplowanaPraca>();

function kluczSesjiWSwoimStanie(): string {
  const { tresc, sesja } = dokument();
  const stan = jestPowierzchnia(tresc) ? 'powierzchnia' : jestTeczka(tresc) ? 'teczka' : jestUkladem(tresc) ? 'uklad' : 'belka';

  return `${stan} ${sesja}`;
}

export function wrocDoPracy(praca: Praca): void {
  const klucz = kluczSesjiWSwoimStanie();
  prace.delete(klucz);
  prace.set(klucz, { praca, tresc: dokument().tresc });
  const [najdawniejsza] = prace.keys();

  if (prace.size > OSTATNIE_PRACE && najdawniejsza !== undefined) prace.delete(najdawniejsza);
}

export function nowyNumerPoKazdejZmianie(): Praca {
  const { tresc } = dokument();
  const jest = prace.get(kluczSesjiWSwoimStanie());

  if (jest?.tresc === tresc) return jest.praca;
  const przodkowie = jest ? [...jest.praca.przodkowie, jest.praca.odmiana].slice(-NAJWIECEJ_PRZODKOW) : [];
  const praca = { id: jest?.praca.id ?? idTakzeBezHttps(), odmiana: idTakzeBezHttps(), przodkowie };
  wrocDoPracy(praca);

  return praca;
}

export const pracaNadKopia = (): Praca => ({ id: idTakzeBezHttps(), odmiana: idTakzeBezHttps(), przodkowie: [] });
