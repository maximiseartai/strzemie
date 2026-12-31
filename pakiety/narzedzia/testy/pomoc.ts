import type { Tresc } from '@strzemie/dokumenty';
import { BladNarzedzia, NARZEDZIA, nowePropozycje, oknoWPamieci, type OknoWPamieci, type WynikNarzedzia } from '../src/index.ts';

export const bezSladu = (t: Tresc): Omit<Tresc, 'agent'> => {
  const { agent: _, ...reszta } = t;

  return reszta;
};

export type Wynik = Record<string, any>;

export function rozmowa(tresc?: Tresc, okno: OknoWPamieci = oknoWPamieci(tresc, 'okno', false)) {
  const propozycje = nowePropozycje();
  const wolajZeZrzutem = (nazwa: string, argumenty: unknown = {}): Promise<WynikNarzedzia> => NARZEDZIA.find((n) => n.nazwa === nazwa)!.wykonaj(argumenty, { okno, propozycje, kto: 'Test', przerwij: new AbortController().signal });
  const wolaj = async (nazwa: string, argumenty: unknown = {}): Promise<Wynik> => (await wolajZeZrzutem(nazwa, argumenty)).wynik;

  const blad = async (nazwa: string, argumenty: unknown): Promise<string> => wolaj(nazwa, argumenty).then((w) => { throw new Error(`Miał być błąd, a jest ${JSON.stringify(w).slice(0, 200)}`); }, (e: unknown) => {
    if (e instanceof BladNarzedzia) return e.message;
    throw e;
  });

  const wersja = async (): Promise<string> => (await wolaj('stan')).wersja as string;
  const zmien = async (...dzialania: unknown[]): Promise<Wynik> => wolaj('zmien', { wersja: await wersja(), dzialania });

  return { okno, wolaj, blad, wersja, zmien };
}
