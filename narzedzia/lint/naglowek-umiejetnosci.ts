import { basename, dirname } from 'node:path';

import { parseDocument } from 'yaml';
import { z } from 'zod';

import type { Uwaga } from './reszta.ts';

export const NAGLOWEK_UMIEJETNOSCI = 'repo/naglowek-umiejetnosci';

const NAGLOWEK = /^---\n([\s\S]*?)\n---\n/u;

const zNaglowek = z.object({ name: z.string(), description: z.string().min(1) });

function powodBledu(tresc: string, katalog: string): string | null {
  const naglowek = NAGLOWEK.exec(tresc)?.[1];

  if (naglowek === undefined) return 'Plik zaczyna się od nagłówka YAML między dwoma wierszami ---.';
  const dokument = parseDocument(naglowek);
  const [blad] = dokument.errors;

  if (blad) return `Nagłówek nie jest poprawnym YAML, więc agent nie wczyta tego pliku. Najczęściej winny jest dwukropek w opisie. ${blad.message.split('\n')[0] ?? ''}`;
  const pola = zNaglowek.safeParse(dokument.toJS());

  if (!pola.success) return 'Nagłówek musi mieć tekst w polach name i description.';

  return pola.data.name === katalog ? null : `Pole name ma być takie jak katalog: ${katalog}.`;
}

export function sprawdzNaglowekUmiejetnosci(plik: string, wczytaj: () => string): Uwaga[] {
  if (basename(plik) !== 'SKILL.md') return [];
  const powod = powodBledu(wczytaj(), basename(dirname(plik)));

  return powod === null ? [] : [{ plik, linia: 1, regula: NAGLOWEK_UMIEJETNOSCI, wartosc: 1, powod }];
}
