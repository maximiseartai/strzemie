import { silyZTablic, szerokosciWspolpracujace, type Projekt, type SilyZTablic, type WynikAnalizy } from '@strzemie/silnik';
import { polowyPlyty, type Teczka } from '@strzemie/strop';
import { jestPlyta } from '../stan/analiza.ts';
import type { RozdzialZPozycji } from '../stan/rozdzial.ts';
import type { PolkaKartki } from './kartka.ts';
import { wstepneBelki, type WstepneKartki } from './wstepne.ts';

type Policzona = Extract<WynikAnalizy, { ok: true }>;

export function polkaBelki(t: Teczka, id: string, nr: number, projekt: Projekt): PolkaKartki | null {
  const polowy = projekt.przekroj.ksztalt === 'teowy' ? polowyPlyty(t, id, nr) : null;

  if (!polowy || projekt.przekroj.ksztalt !== 'teowy') return null;
  const miejsca = szerokosciWspolpracujace(projekt, polowy);

  return miejsca.length > 0 ? { przyjeta: projekt.przekroj.bf, miejsca } : null;
}

export const tablicePozycji = (projekt: Projekt, wynik: WynikAnalizy): SilyZTablic | null =>
  (!wynik.ok || (jestPlyta(wynik) && wynik.plyta.metoda === 'plastyczna') ? null : silyZTablic(projekt, wynik.analiza));

const zWielkiej = (tekst: string): string => `${tekst.charAt(0).toUpperCase()}${tekst.slice(1)}`;

export const rozdzialWstepny = (w: WstepneKartki | null): RozdzialZPozycji[] => (w && w.kroki.length > 0 ? [{ tytul: 'Wymiary wstępne z obciążeń', czesci: [{ nazwa: null, zdanie: `${zWielkiej(w.zdanie)}.`, kroki: w.kroki }] }] : []);

export function rozdzialyBelkiStropu(t: Teczka, id: string, nr: number, wynik: Policzona): RozdzialZPozycji[] {
  const { projekt } = wynik.model;
  const wstepne = wstepneBelki(jestPlyta(wynik) ? { rodzaj: 'plyta', plyta: wynik.plyta, projekt, wynik } : { rodzaj: 'belka', projekt, wynik });
  const [polka, tablice] = [polkaBelki(t, id, nr, projekt), tablicePozycji(projekt, wynik)];

  return [
    ...rozdzialWstepny(wstepne),
    ...(polka ? [{ tytul: 'Szerokość współpracująca płyty', czesci: polka.miejsca.map((m) => ({ nazwa: m.nazwa, zdanie: null, kroki: m.kroki })) }] : []),
    ...(tablice ? [{ tytul: 'Siły z tablic', czesci: [{ nazwa: null, zdanie: 'Tablice są dla równych przęseł. Dalej idą siły z programu, bo liczą się z szerokością podpór.', kroki: tablice.kroki }] }] : []),
  ];
}
