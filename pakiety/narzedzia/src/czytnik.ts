import type { Json } from '@strzemie/edycja/json';
import { wczytajTresc, type Tresc } from '@strzemie/dokumenty';
import type { Uklad } from '@strzemie/uklady';
import { ZodError } from 'zod';
import { czemuNieZmieniono, pustyRysunek } from './pusty.ts';
import { bezObcychPol, zgubionePola, type Surowe } from './sciezka.ts';
import { BladNarzedzia, opisBledow } from './typ.ts';
import { cytat, idy, zdanie, type Zdanie } from './zdanie.ts';

export interface Wczytana {
  readonly tresc: Tresc;
  readonly uwagi: readonly Zdanie[];
}

function wczytaj(t: Json): Tresc {
  try {
    return wczytajTresc(t);
  } catch (e) {
    const pusty = pustyRysunek(t);
    const czemu = pusty && czemuNieZmieniono(pusty);

    if (czemu) throw new BladNarzedzia(czemu);

    if (e instanceof ZodError) throw new BladNarzedzia(zdanie`Nic nie zmieniono. ${opisBledow(e)}`);
    throw new BladNarzedzia(e instanceof Error ? cytat(e.message) : zdanie`To nie jest dokument Strzemienia.`);
  }
}

export function wczytanaTresc(t: Json): Wczytana {
  const tresc = wczytaj(t);
  const obce = zgubionePola(t, tresc);

  return { tresc, uwagi: obce.length > 0 ? [zdanie`W zapisie są pola, których program nie zna, więc je pominął: ${idy(obce)}.`] : [] };
}

export const trescZOkna = (t: Json): Tresc => pustyRysunek(t) ?? wczytanaTresc(t).tresc;

export function poprawnaTresc(t: Json): Tresc {
  const przyjeta = wczytaj(t);
  bezObcychPol(t, przyjeta);

  return przyjeta;
}

export function przyjmijUklad({ surowe }: Surowe): Uklad {
  const tresc = poprawnaTresc(surowe);

  if (!('rodzaj' in tresc) || tresc.rodzaj !== 'uklad') throw new BladNarzedzia(zdanie`Nic nie zmieniono. Po tej zmianie to nie byłaby konstrukcja z prętów.`);

  return tresc;
}
