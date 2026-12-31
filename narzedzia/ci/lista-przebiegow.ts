import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { pytajCierpliwie } from './pytaj.ts';

const WSPOLNA_LISTA = 'runs?per_page=100';

const LISTA_SWIEZA_MS = 15_000;

const SPOZA_LISTY_MS = 60_000;

const zPrzebiegi = z.object({
  workflow_runs: z.array(z.object({ id: z.number(), status: z.string(), html_url: z.string(), path: z.string(), head_sha: z.string(), head_branch: z.string().nullable() })),
});

export type PrzebiegZListy = z.output<typeof zPrzebiegi>['workflow_runs'][number];

export type Droga = (sciezka: string, swiezeMs?: number) => Promise<string>;

async function wczytaj(droga: Droga, [sciezka, swiezeMs]: readonly [string, number]): Promise<readonly PrzebiegZListy[]> {
  const w = odczytajJson(zPrzebiegi, await droga(sciezka, swiezeMs));

  if (!w.ok) throw new Error(`GitHub odpowiedział inaczej niż zwykle: ${w.powod}`);

  return w.dane.workflow_runs;
}

export const ostatniePrzebiegi = async (droga: Droga = pytajCierpliwie): Promise<readonly PrzebiegZListy[]> => await wczytaj(droga, [WSPOLNA_LISTA, LISTA_SWIEZA_MS]);

export interface Szukany {
  readonly sha: string;
  readonly plik: string;
}

export async function przebiegCommita({ sha, plik }: Szukany, droga: Droga = pytajCierpliwie): Promise<PrzebiegZListy | undefined> {
  const zTegoPliku = ({ path }: PrzebiegZListy): boolean => path.startsWith(plik);
  const naLiscie = (await ostatniePrzebiegi(droga)).find((przebieg) => przebieg.head_sha === sha && zTegoPliku(przebieg));

  return naLiscie ?? (await wczytaj(droga, [`runs?head_sha=${sha}&event=push`, SPOZA_LISTY_MS])).find(zTegoPliku);
}
