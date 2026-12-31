import { OZNACZENIA, type Oznaczenia, type Uczelnia } from '@strzemie/metody';
import { z } from 'zod';

import { doPamieci, zPamieci } from '../stan/pamiec-przegladarki.ts';

const KLUCZ = 'strzemie-oznaczenia';

const DOMYSLNE: Oznaczenia = { uczelnia: 'poznan', poprzeczna: OZNACZENIA.poznan.poprzeczna };

const zUczelnia = z.custom<Uczelnia>((id) => Object.hasOwn(OZNACZENIA, String(id)));

const zZapamietane = z.string().transform((zapis) => zapis.split(' ')).pipe(z.tuple([zUczelnia, z.enum(['T', 'V'])])).transform(([uczelnia, poprzeczna]): Oznaczenia => ({ uczelnia, poprzeczna }));

export function zapamietaneOznaczenia(): Oznaczenia {
  return zPamieci(KLUCZ, zZapamietane) ?? DOMYSLNE;
}

export const zapamietajOznaczenia = ({ uczelnia, poprzeczna }: Oznaczenia): boolean => doPamieci(KLUCZ, `${uczelnia} ${poprzeczna}`);
