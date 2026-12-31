import { posix } from 'node:path';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import type { Uwaga } from './reszta.ts';

export const BLIZNIACZE_NAZWY = 'repo/blizniacze-nazwy';

const KOD = /\.tsx?$/u;

const zProjekt = z.object({ files: z.array(z.string()).default([]) });

function wpisaneWProst(projekt: string, tresc: string): string[] {
  const odczytane = odczytajJson(zProjekt, tresc);

  if (!odczytane.ok) throw new Error(`${projekt}: ${odczytane.powod}`);

  return odczytane.dane.files.map((plik) => posix.join(posix.dirname(projekt), plik));
}

export function blizniaczeNazwy(pliki: readonly string[], wczytaj: (plik: string) => string): Uwaga[] {
  const znane = new Set(pliki.filter((plik) => posix.basename(plik) === 'tsconfig.json').flatMap((projekt) => wpisaneWProst(projekt, wczytaj(projekt))));
  const zwykle = new Map(pliki.flatMap((plik) => (plik.endsWith('.ts') ? [[plik.replace(KOD, '').toLowerCase(), plik] as const] : [])));

  return pliki.flatMap((plik) => {
    const blizniak = plik.endsWith('.tsx') ? zwykle.get(plik.replace(KOD, '').toLowerCase()) : undefined;

    if (blizniak === undefined || znane.has(plik)) return [];

    return [{
      plik, linia: 1, regula: BLIZNIACZE_NAZWY, wartosc: 1,
      powod: `Na Macu i w Windowsie to dla kompilatora ten sam plik co ${posix.basename(blizniak)}, więc lint nie zna jego typów. Nazwij go inaczej.`,
    }];
  });
}
