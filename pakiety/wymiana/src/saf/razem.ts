import { mnoznikiTeraz, type Uklad } from '@strzemie/uklady';
import { zapiszSaf } from './zapis.ts';

export const RAZEM_W_SAF = 'RAZEM';

export function zapiszSafZRazem(u: Uklad): ReturnType<typeof zapiszSaf> {
  const teraz = mnoznikiTeraz(u.przypadki);
  const mnozniki = Object.fromEntries(u.przypadki.flatMap((c, k) => (teraz[k] ? [[c.id, 1]] : [])));

  return zapiszSaf({ ...u, kombinacje: [...(u.kombinacje ?? []), { id: RAZEM_W_SAF, nazwa: 'Wszystko naraz', mnozniki }] });
}
