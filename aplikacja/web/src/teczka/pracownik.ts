/** Web Worker ze sprawdzeniami elementów stropu. Jeden element trwa od kilku do kilkudziesięciu milisekund, a dobór całego stropu sekundy. */
import { dobierzStrop, policzSily, type Sily, type Teczka } from '@strzemie/strop';
import { config } from 'zod';
import { odpowiadaj } from '../stan/pracownik.ts';
import { ocen } from './ocena.ts';
import type { UmowaStropu } from './sprawdzanie.ts';

config({ jitless: true });

interface PoliczonaTeczka {
  readonly nr: number;
  readonly teczka: Teczka;
  readonly sily: Sily;
}

let ostatnia: PoliczonaTeczka | null = null;

function zSilami(nr: number, teczka: Teczka): PoliczonaTeczka {
  if (ostatnia?.nr !== nr) ostatnia = { nr, teczka, sily: policzSily(teczka) };

  return ostatnia;
}

odpowiadaj<UmowaStropu>((pytanie, liczyDalej) => (pytanie.rodzaj === 'dobor'
  ? { rodzaj: 'dobor', teczka: dobierzStrop(pytanie.teczka, pytanie.co, liczyDalej) }
  : { rodzaj: 'element', ocena: ocen(zSilami(pytanie.nrTeczki, pytanie.teczka), pytanie.id) }));
