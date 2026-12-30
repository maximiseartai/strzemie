/** Wstawianie wyniku `ileUniesie` z powrotem do projektu i ocena przez `analizuj`, czyli drogą, którą idzie ekran. */
import type { Pytanie } from '../src/dopuszczalne.ts';
import type { Obciazenie, Projekt, Sprawdzenie } from '../src/index.ts';
import { policz } from './pomoc.ts';

/** Dopisuje obciążenie do projektu, pomnożone przez `razy`. */
export const zObciazeniem = (p: Projekt, o: Obciazenie, razy = 1): Projekt => ({
  ...p, obciazenia: [...p.obciazenia, o.rodzaj === 'sila' ? { ...o, P: o.P * razy } : o.rodzaj === 'liniowe' ? { ...o, q1: o.q1 * razy, q2: o.q2 * razy } : o],
});

/** Największe wytężenie warunków, które ograniczają obciążenie, liczone przez `analizuj`. */
export function wytezenie(p: Projekt, warunki: Pytanie['warunki']): number {
  const liczySie = (s: Sprawdzenie) => s.status !== 'nieDotyczy' && (s.grupa === 'nosnosc' || s.id === 'zakotwienieNaPodporze'
    || (warunki === 'nosnoscIUzytkowalnosc' && s.grupa === 'uzytkowalnosc' && !/^sgu-(as-min|boki|beton-quasi)/.test(s.id)));
  return Math.max(...policz(p).analiza.sprawdzenia.filter(liczySie).map((s) => s.wytezenie));
}
