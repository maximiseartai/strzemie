/** Obciążenie, które trafia do projektu. Ma dokładnie tę wartość, którą widać na ekranie. */
import type { Obciazenie, Pochodzenie, Pytanie, Uniesie } from '@strzemie/silnik';
import { wDol } from './zdania.ts';

export const NAZWA_OBCIAZENIA: Record<Pochodzenie['rodzaj'], string> = { uzytkowe: 'Ludzie', stale: 'Dołożone na stałe', sprzet: 'Sprzęt' };

export function doProjektu(u: Uniesie, { obciazenie, pochodzenie }: Omit<Pytanie, 'warunki'>): Obciazenie {
  const nazwa = NAZWA_OBCIAZENIA[pochodzenie.rodzaj];
  const ile = wDol(u);
  const { obciazenie: o } = u;
  if (o.rodzaj === 'sila') return { ...o, nazwa, P: ile };
  if (o.rodzaj !== 'liniowe') return o;
  const q = obciazenie.rodzaj === 'powierzchniowe' ? ile * obciazenie.szerokosc : ile;
  return { ...o, nazwa, q1: q, q2: q };
}
