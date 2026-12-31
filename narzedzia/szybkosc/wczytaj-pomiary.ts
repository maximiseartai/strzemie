import { pathToFileURL } from 'node:url';

import { odczytaj } from '@strzemie/silnik/granica';
import { z } from 'zod';

import type { Pomiar } from '../../pakiety/silnik/testy/szybkosc.ts';

const zPomiar = z.custom<Pomiar>((pomiar) => z.looseObject({ nazwa: z.string(), przygotuj: z.function() }).safeParse(pomiar).success);

const zPlikPomiarow = z.looseObject({ POMIARY: z.array(zPomiar) });

export async function wczytajPomiary(plik: string): Promise<readonly Pomiar[]> {
  const odczytany = odczytaj(zPlikPomiarow, await import(pathToFileURL(plik).href));

  if (!odczytany.ok) {
    throw new Error(`${plik}: ${odczytany.powod}`);
  }

  return odczytany.dane.POMIARY;
}
