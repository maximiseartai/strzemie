import { readFileSync } from 'node:fs';
import { odczytajJson } from '@strzemie/silnik/granica';
import type { z } from 'zod';

export function odczytajPlikJson<Schemat extends z.ZodType>(schemat: Schemat, sciezka: string): z.output<Schemat> | null {
  let tekst: string;

  try {
    tekst = readFileSync(sciezka, 'utf8');
  } catch {
    return null;
  }

  const plik = odczytajJson(schemat, tekst);

  return plik.ok ? plik.dane : null;
}
