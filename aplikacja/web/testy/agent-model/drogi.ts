import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { zJson, type Json } from '@strzemie/edycja/json';
import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

const FOLDER = resolve(import.meta.dirname, '../../../../.agents/skills/verify-agent/model');

const zStart = z.strictObject({ znaOkno: z.boolean(), gest: z.boolean() });

interface Drzewo {
  readonly [krok: string]: Drzewo;
}

const zDrzewo: z.ZodType<Drzewo> = z.record(z.string(), z.lazy(() => zDrzewo));

const zDroga = z.strictObject({ start: zStart, kroki: z.array(z.string()) });

const zDrogi = z.strictObject({ skrot: z.string(), opowiesci: z.record(z.string(), zDroga), opowiesciPrzenoszenia: z.record(z.string(), zDroga), polecenia: zDrzewo, przenoszenie: zDrzewo });

export type Start = z.infer<typeof zStart>;

export type Droga = z.infer<typeof zDroga>;

const wczytaj = (plik: string): string => readFileSync(resolve(FOLDER, plik), 'utf8');

const odczytane = odczytajJson(zDrogi, wczytaj('drogi.json'));

if (!odczytane.ok) throw new Error(odczytane.powod);

const { dane } = odczytane;

const galezie = (drzewo: Drzewo): string[][] => Object.entries(drzewo).flatMap(([krok, dalej]) => (Object.keys(dalej).length === 0 ? [[krok]] : galezie(dalej).map((reszta) => [krok, ...reszta])));

const drogiZ = (drzewo: Drzewo): Droga[] => Object.entries(drzewo).flatMap(([start, dalej]) => {
  const w = odczytajJson(zStart, start);

  if (!w.ok) throw new Error(w.powod);

  return galezie(dalej).map((kroki) => ({ start: w.dane, kroki }));
});

export function jsonZ(tekst: string): Json {
  const w = odczytajJson(zJson, tekst);

  if (!w.ok) throw new Error(w.powod);

  return w.dane;
}

export const OPOWIESCI = dane.opowiesci;

export const OPOWIESCI_PRZENOSZENIA = dane.opowiesciPrzenoszenia;

export const DROGI_POLECEN = drogiZ(dane.polecenia);

export const DROGI_PRZENOSZENIA = drogiZ(dane.przenoszenie);

export const skrotZapisany = dane.skrot;

export const skrotModelu = (): string => createHash('sha256').update(['Agent.tla', 'Agent-szeroko.cfg', 'Agent-pamiec.cfg'].map(wczytaj).join('\n')).digest('hex');

export interface KrokModelu {
  readonly akcja: string;
  readonly dopisek: string;
  readonly obraz: string;
}

export function rozdziel(krok: string): KrokModelu {
  const [lewa = '', obraz = ''] = krok.split(' → ');
  const [akcja = '', dopisek = ''] = lewa.split(' ');

  return { akcja, dopisek, obraz };
}
