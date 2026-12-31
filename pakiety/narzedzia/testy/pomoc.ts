import type { Tresc } from '@strzemie/dokumenty';
import type { Json, PolaJson } from '@strzemie/edycja/json';
import { BladNarzedzia, nowePropozycje, oknoWPamieci, type OknoWPamieci, type WynikNarzedzia } from '../src/index.ts';
import { odczytajWynik, PO_NAZWIE, type Nazwa, type Wynik } from './wyniki.ts';

export const bezSladu = (t: Tresc): Omit<Tresc, 'agent'> => {
  const { agent: _, ...reszta } = t;

  return reszta;
};

export const PO_ANGIELSKU = /\b(?:invalid|expected|received|unrecognized|required|too (?:small|big)|must|undefined|string|number|boolean|array|object|input|option|items?|characters?|value)\b/i;

export function rozmowa(tresc?: Tresc, okno: OknoWPamieci = oknoWPamieci(tresc, 'okno', false)) {
  const propozycje = nowePropozycje();
  const wywolaj = (nazwa: Nazwa, argumenty: PolaJson): Promise<WynikNarzedzia> => PO_NAZWIE[nazwa].wykonaj(argumenty, { okno, propozycje, kto: 'Test', przerwij: new AbortController().signal });
  const wolaj = async <N extends Nazwa>(nazwa: N, argumenty: PolaJson = {}): Promise<Wynik<N>> => odczytajWynik(nazwa, (await wywolaj(nazwa, argumenty)).wynik);

  const blad = async (nazwa: Nazwa, argumenty: PolaJson): Promise<string> => wywolaj(nazwa, argumenty).then(({ wynik }) => { throw new Error(`Miał być błąd, a jest ${JSON.stringify(wynik).slice(0, 200)}`); }, (e: Error) => {
    if (e instanceof BladNarzedzia) return e.message;
    throw e;
  });

  const wersja = async (): Promise<string> => (await wolaj('stan')).wersja;
  const zmien = async (...dzialania: Json[]): Promise<Wynik<'zmien'>> => wolaj('zmien', { wersja: await wersja(), dzialania });

  return { okno, wolaj, blad, wersja, zmien };
}
