import { OZNACZENIA, type Oznaczenia, type Uczelnia } from '@strzemie/metody';
import { z } from 'zod';

import { doPamieci, zPamieci } from '../stan/pamiec-przegladarki.ts';
import { klucze } from '@strzemie/silnik/krotki';

const KLUCZ = 'strzemie-oznaczenia';

const DOMYSLNE: Oznaczenia = { uczelnia: 'poznan', poprzeczna: OZNACZENIA.poznan.poprzeczna };

const UCZELNIE = new Map<string, Uczelnia>(klucze(OZNACZENIA).map((id) => [id, id]));

const POPRZECZNE = new Map<string, Oznaczenia['poprzeczna']>([['T', 'T'], ['V', 'V']]);

export function zapamietaneOznaczenia(): Oznaczenia {
  const [id = '', litera = ''] = (zPamieci(KLUCZ, z.string()) ?? '').split(' ');
  const [uczelnia, poprzeczna] = [UCZELNIE.get(id), POPRZECZNE.get(litera)];

  return uczelnia && poprzeczna ? { uczelnia, poprzeczna } : DOMYSLNE;
}

export const zapamietajOznaczenia = ({ uczelnia, poprzeczna }: Oznaczenia): boolean => doPamieci(KLUCZ, `${uczelnia} ${poprzeczna}`);
