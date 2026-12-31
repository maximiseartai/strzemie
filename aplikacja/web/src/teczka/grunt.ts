/** Co stopa robi z gruntem, jedną liczbą. Liczy to `policzStope`, z ciężarem stopy, zasypką i posadzką, więc strop i ekran stopy mówią to samo. */
import type { Element, SilySztuki, Teczka } from '@strzemie/strop';
import { ID_STOPY, policzStopeUkladu } from '@strzemie/uklady';
import { zJednostka } from '../format.ts';
import { ukladElementu } from './ekrany.ts';

/** null = na stopie nic nie stoi albo jej wymiarów nie da się policzyć. */
export function naGrunt(t: Teczka, e: Extract<Element, { rodzaj: 'stopa' }>, s: SilySztuki): { nazwa: string; wartosc: string } | null {
  if (s.dostaje.length === 0) return null;
  const r = policzStopeUkladu(ukladElementu(t, e, s), ID_STOPY);
  if (!r.ok) return null;
  const { opor, zOdplywem, bezOdplywu } = r.wynik.grunt;
  if (opor) return { nazwa: 'Nacisk na grunt', wartosc: `${zJednostka(opor.sigma, 'nacisk')} z ${zJednostka(opor.q, 'nacisk')}` };
  const w = [zOdplywem, bezOdplywu].filter((q) => q !== null).reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a));
  return { nazwa: 'Nośność gruntu', wartosc: `${zJednostka(w.Vd, 'sila')} z ${zJednostka(w.Rd, 'sila')}` };
}
