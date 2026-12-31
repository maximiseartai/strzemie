import { OZNACZENIA, type Oznaczenia, type Uczelnia } from '@strzemie/metody';
import { odczytaj } from '@strzemie/silnik/granica';
import { z } from 'zod';

const KLUCZ = 'strzemie-oznaczenia';

const DOMYSLNE: Oznaczenia = { uczelnia: 'poznan', poprzeczna: OZNACZENIA.poznan.poprzeczna };

const zUczelnia = z.custom<Uczelnia>((id) => Object.hasOwn(OZNACZENIA, String(id)));

const zZapamietane = z.string().transform((zapis) => zapis.split(' ')).pipe(z.tuple([zUczelnia, z.enum(['T', 'V'])])).transform(([uczelnia, poprzeczna]): Oznaczenia => ({ uczelnia, poprzeczna }));

export function zapamietaneOznaczenia(): Oznaczenia {
  try {
    const zapamietane = odczytaj(zZapamietane, globalThis.localStorage.getItem(KLUCZ));

    return zapamietane.ok ? zapamietane.dane : DOMYSLNE;
  } catch {
    return DOMYSLNE;
  }
}

export function zapamietajOznaczenia({ uczelnia, poprzeczna }: Oznaczenia): boolean {
  try {
    globalThis.localStorage?.setItem(KLUCZ, `${uczelnia} ${poprzeczna}`);

    return true;
  } catch {
    return false;
  }
}
