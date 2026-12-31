import type { Json } from '@strzemie/edycja/json';
import { wczytajTresc, type Tresc } from '@strzemie/dokumenty';
import type { Uklad } from '@strzemie/uklady';
import { ZodError } from 'zod';
import { bezObcychPol, type Surowe } from './sciezka.ts';
import { BladNarzedzia, opisBledow } from './typ.ts';

export function poprawnaTresc(t: Json): Tresc {
  let przyjeta: Tresc;

  try {
    przyjeta = wczytajTresc(t);
  } catch (e) {
    if (e instanceof ZodError) throw new BladNarzedzia(`Nic nie zmieniono. ${opisBledow(e)}`);
    throw new BladNarzedzia(e instanceof Error ? e.message : 'To nie jest dokument Strzemienia.');
  }

  bezObcychPol(t, przyjeta);

  return przyjeta;
}

export function przyjmijUklad({ surowe }: Surowe): Uklad {
  const tresc = poprawnaTresc(surowe);

  if (!('rodzaj' in tresc) || tresc.rodzaj !== 'uklad') throw new BladNarzedzia('Nic nie zmieniono. Po tej zmianie to nie byłaby konstrukcja z prętów.');

  return tresc;
}
