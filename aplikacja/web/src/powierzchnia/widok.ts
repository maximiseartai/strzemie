/** Kiedy obraz podjeżdża. W trakcie ciągnięcia stoi pod ręką, a po puszczeniu całość znowu mieści się w wolnym miejscu. */
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { jedz, KIERUNKI_KAMERY, rzut, useKamera } from '../uklad/kamera.ts';
import { doKamery, kadruj, rogiBryly, type Wolne } from './przestrzen.ts';
import { ekran, ustaw } from './stan.ts';

let wolne: Wolne = { lewo: 0, prawo: 800, gora: 0, dol: 600 };
let telefon = false;
export function ustawMiejsce(w: Wolne, t: boolean): void {
  wolne = w;
  telefon = t;
}

/** Miejsce na to, co ma stały rozmiar: obciążenia u góry, wymiar z lewej, a na dole podpory, reakcje i wymiar. */
function zapas(praca: 'tarcza' | 'plyta'): Wolne {
  const [duzy, maly] = praca === 'tarcza' ? [{ lewo: 84, prawo: 44, gora: 84, dol: 124 }, { lewo: 40, prawo: 16, gora: 50, dol: 102 }] : [{ lewo: 84, prawo: 60, gora: 84, dol: 84 }, { lewo: 40, prawo: 20, gora: 52, dol: 48 }];
  return telefon ? maly : duzy;
}

/** Z czego się zaczyna: ścianę widać na wprost, a płytę z ukosa, bo dopiero wtedy widać, że się ugina. */
export const widokStartowy = (praca: 'tarcza' | 'plyta', pustaKartka: boolean): IdWidoku => (praca === 'tarcza' ? 'bok' : pustaKartka ? 'gora' : 'start');

export function pokazCalosc(odRazu = false): void {
  const { powierzchnia: p } = usePowierzchnia.getState();
  if (!p) return;
  const { widok } = ekran();
  jedz(kadruj(p, widok ? KIERUNKI_KAMERY[widok] : doKamery(useKamera.getState()), wolne, zapas(p.praca)), odRazu);
}
export function patrz(widok: IdWidoku): void {
  ustaw({ widok });
  pokazCalosc();
}
/** Czy ktoś przybliżył albo przesunął obraz tak, że nie widać całości. */
export function jestCalosc(): boolean {
  const { powierzchnia: p } = usePowierzchnia.getState();
  if (!p || p.obrys.length === 0) return true;
  const k = useKamera.getState();
  const px = rogiBryly(p).map(rzut(k));
  if (px.some(([x, y]) => x < wolne.lewo || x > wolne.prawo || y < wolne.gora || y > wolne.dol)) return false;
  return k.s > 0.6 * kadruj(p, doKamery(k), wolne, zapas(p.praca)).s;
}
