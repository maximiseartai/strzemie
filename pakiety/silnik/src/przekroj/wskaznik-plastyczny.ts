import { przekrojKlockow } from './naprezenia-klockow.ts';
import type { Profil } from './profile.ts';
import { uplastycznienie } from './uplastycznienie.ts';
import { wymagane } from '../wymagane.ts';

export function wskaznikPlastyczny({ nazwa }: Profil): number | null {
  const przekroj = przekrojKlockow([{ id: nazwa, ksztalt: { rodzaj: 'profil', nazwa, polowa: false }, x: 0, y: 0, obrot: 0, odbity: false, odjety: false }]);
  const u = uplastycznienie(wymagane(przekroj, `przekrój profilu ${nazwa}`));

  return u.ok ? u.wynik.WplCm3 : null;
}
