import { silySztuki, ukladSlupa, type Sily, type Teczka } from '@strzemie/strop';
import { ID_SLUPA, policzSlupUkladu, type Uklad } from '@strzemie/uklady';
import { przekrojSlupa } from '@strzemie/edycja/slup';
import { wynikSlupa } from '../slup/wynik.ts';
import type { SlupNadStopa, useUklad } from '../stan/uklad.ts';
import { element } from '../teczka/opisy.ts';
import { rola, wWezle } from '@strzemie/edycja/uklad';

export function slupNaWezle(uklad: Uklad, wezel: string): SlupNadStopa | null {
  const p = wWezle(uklad, wezel).find((q) => rola(uklad, q) === 'slup' && przekrojSlupa(uklad, q) !== null);
  const w = p && wynikSlupa(uklad, p.id);

  return p && w?.ok ? { dane: w.s.dane, wzdluzL: Math.round((p.obrot ?? 0) / 90) % 2 === 0 ? 'h' : 'b', przyklad: w.przyklad } : null;
}

export const slupNadStopa = ({ uklad, stopa, zeStropu }: Pick<ReturnType<typeof useUklad.getState>, 'uklad' | 'stopa' | 'zeStropu'>): SlupNadStopa | null =>
  zeStropu?.slupNaStopie?.() ?? (uklad === null || stopa === null ? null : slupNaWezle(uklad, stopa));

export function slupWStropie(t: Teczka, wszystkie: Sily, id: string, nr: number): SlupNadStopa | null {
  const nad = t.polaczenia.find((p) => p.do.element === id && (p.do.nr ?? 0) === nr)?.z;
  const e = nad && element(t, nad.element);
  const sily = nad && silySztuki(wszystkie, nad.element, nad.nr ?? 0);

  if (!sily || e?.rodzaj !== 'slup' || !e.slup.zbrojenie) return null;
  const s = policzSlupUkladu(ukladSlupa(t, sily), ID_SLUPA);

  return s.ok ? { dane: s.dane, wzdluzL: 'b', przyklad: false } : null;
}
