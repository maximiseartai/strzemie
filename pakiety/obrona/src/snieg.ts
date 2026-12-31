import type { Uklad } from '@strzemie/uklady';
import type { Pytanie } from './pytanie.ts';
import { LiczbaZMiejscem, Slad } from './slad.ts';
import { Zdanie } from './zdanie.ts';

const INNE = ['C_e', 'C_t', 's_k'] as const;

export function pytaniaSniegu(u: Uklad): Pytanie[] {
  const slad = Slad.sniegu(u);
  const ksztalt = slad && LiczbaZMiejscem.zRozdzialu(slad, 'snieg', String.raw`\mu_1`);

  if (!ksztalt) return [];

  return [{
    id: 'snieg-skad', element: 'snieg', rozumienie: true, cwiczenie: null, zmiana: null, tresc: Zdanie.z('Skąd wzięło się ', ksztalt, ' w obciążeniu śniegiem?'),
    odpowiedz: { rodzaj: 'skad', wlasciwa: ksztalt, inne: INNE.flatMap((s) => LiczbaZMiejscem.zRozdzialu(slad, 'snieg', s) ?? []) }, krok: ksztalt,
  }];
}
