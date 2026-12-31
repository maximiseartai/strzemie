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

export function wrocDoPracy(praca: Praca, tresc: Tresc = dokument().tresc): void {
  const klucz = kluczSesjiWSwoimStanie();
  prace.delete(klucz);
  prace.set(klucz, { praca, tresc });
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

interface NaLiscie {
  readonly id: string;
  readonly odmiana?: string | undefined;
}

export function zacznijOdTegoCoNaLiscie({ id, odmiana }: NaLiscie): void {
  if (odmiana !== undefined) wrocDoPracy({ id, odmiana, przodkowie: [] });
}

export function zastepuje(odmiana: string | undefined): void {
  const praca = nowyNumerPoKazdejZmianie();

  if (odmiana !== undefined) wrocDoPracy({ ...praca, przodkowie: [...praca.przodkowie, odmiana].slice(-NAJWIECEJ_PRZODKOW) });
}

export function poZapisie(wyslana: string, naLiscie: string | undefined): void {
  const praca = nowyNumerPoKazdejZmianie();

  if (naLiscie === undefined) return;
  const od = praca.odmiana === wyslana ? praca.przodkowie.length : Math.max(praca.przodkowie.indexOf(wyslana), 0);
  wrocDoPracy({ ...praca, przodkowie: [...(naLiscie === wyslana ? [] : [naLiscie]), ...praca.przodkowie.slice(od)].slice(-NAJWIECEJ_PRZODKOW) });
}

export function rozpoznajTenDokument(): () => boolean {
  const klucz = kluczSesjiWSwoimStanie();
  const id = dokument().zrodlo?.id ?? nowyNumerPoKazdejZmianie().id;

  return () => kluczSesjiWSwoimStanie() === klucz || dokument().zrodlo?.id === id;
}

const NAJDLUZSZE_ID = 64;

export const toSamoIdWKazdejKarciePoUsunieciu = (usuniete: string): string => `od-nowa-${usuniete}`.slice(0, NAJDLUZSZE_ID);

export const pracaNadKopia = (): Praca => ({ id: idTakzeBezHttps(), odmiana: idTakzeBezHttps(), przodkowie: [] });
