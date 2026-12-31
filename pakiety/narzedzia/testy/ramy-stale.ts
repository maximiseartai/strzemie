import type { Uklad } from '@strzemie/uklady';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';

const STALE = new Set(['STA1', 'STA2']);

export function ramaPodStalym(ziarno: number): Uklad {
  const u = losowaRama(ziarno);

  return { ...u, przypadki: u.przypadki.filter((p) => STALE.has(p.id)), obciazenia: u.obciazenia.filter((o) => STALE.has(o.przypadek)) };
}
