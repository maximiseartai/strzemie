/** Droga do stopy ze słupa i z ramy, i powrót tam, skąd ktoś przyszedł. Stopę ze stropu otwiera `teczka/otworz.ts`, bo należy do niego. */
import type { SilyStopy } from '@strzemie/silnik';
import { nowaKonstrukcja, zapisz } from '../api/zapis.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import type { SilyZeSlupa } from '../stan/na-stope.ts';
import { pokazStope, useUklad, zmienUklad } from '../stan/uklad.ts';
import { useWidok, type SkadPrzyszedl } from '../stan/widok.ts';
import { policzona, stopaPodSlup, zeStopaRamy } from './model.ts';
import { odNowa, stanStopy } from './stan.ts';
import { wymagane } from '@strzemie/silnik/krotki';
import { otwartaRama } from './podstawa.ts';

const NA_BRYLE = { strona: 'belka', widok: '3d', panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null, sprawdzenie: null } as const;

export async function otworzZeSlupa({ nazwa, slup, beton, zestawy, uwaga, wroc }: SilyZeSlupa): Promise<void> {
  const gotowa = stopaPodSlup({ nazwa, slup, beton, zestawy, uwaga });
  await nowaKonstrukcja(gotowa);
  // Takiej stopy nie da się odtworzyć bez słupa, więc trafia na listę od razu, a nie po pierwszej zmianie.
  useUklad.setState({ zapisany: null });
  odNowa({ powrot: { nazwa, sesja: useUklad.getState().sesja, wroc } });
  useWidok.setState(NA_BRYLE);
  const r = policzona(gotowa);
  if (!r.ok) powiadom({ tytul: 'Stopy nie da się jeszcze policzyć', opis: wymagane(r.uwagi[0], 'uwaga').tresc });
}

/** Widok ramy, z którego otwarto stopę. */
let skad: SkadPrzyszedl = { strona: 'belka', widok: '3d' };

/** Stopa pod słupem ramy na ekranie. Dokument zostaje ten sam, a stopa bierze siły z jego obwiedni. @param sily zestaw, od którego zaczynają rysunki */
export function otworzStopeRamy(wezel: string, sily?: SilyStopy): void {
  // Ze słupa wraca się do zestawienia, w którym stoją siły tej stopy.
  const { strona, widok } = useWidok.getState();
  skad = useUklad.getState().slup === null ? { strona, widok } : { strona: 'belka', widok: 'obliczenia' };
  pokazStope(wezel);
  zmienUklad((u) => zeStopaRamy(u, wezel));
  const r = policzona(otwartaRama());
  const ta = (a: SilyStopy, b: SilyStopy) => Math.hypot(a.V - b.V, a.H.L - b.H.L, a.H.B - b.H.B, a.M.L - b.M.L, a.M.B - b.M.B) < 1e-3;
  const nr = sily && r.ok ? r.wynik.kombinacje.findIndex((k) => ta(k.obliczeniowe.slup, sily)) : -1;
  odNowa({ kombinacja: nr < 0 ? null : nr });
  useWidok.setState(NA_BRYLE);
}

export async function wroc(): Promise<void> {
  if (useUklad.getState().stopa !== null) {
    pokazStope(null);
    useWidok.setState({ ...NA_BRYLE, ...skad });
    return;
  }
  const { powrot } = stanStopy();
  if (!powrot) return;
  // Powrót podmienia dokument, a ostatnia zmiana czeka jeszcze na zapis.
  await zapisz();
  odNowa();
  useWidok.setState(NA_BRYLE);
  powrot.wroc();
}
