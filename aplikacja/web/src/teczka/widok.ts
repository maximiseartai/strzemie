/** Skąd patrzy kamera na strop. Miejsce jest zawsze na strop rozsunięty, więc klik w podłogę nie rusza obrazu pod kursorem. */
import { useTeczka } from '../stan/teczka.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { iloczyn, jedz, osieKamery, useKamera, type Kamera } from '../uklad/kamera.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import { bryly } from './geometria.ts';
import { silyStropu, strop, ustaw } from './stan.ts';

export interface Wolne {
  lewo: number;
  prawo: number;
  gora: number;
  dol: number;
}
let wolne: Wolne = { lewo: 0, prawo: 800, gora: 0, dol: 600 };
let naRzucie = false;
export const ustawMiejsce = (w: Wolne, rzut: boolean): void => { wolne = w; naRzucie = rzut; };

/** Dłuższy bok hali leży na rzucie poziomo, więc strop z podciągami w poprzek jest obrócony. */
const obrocony = (rzut: { x0: number; x1: number; z0: number; z1: number }): boolean => rzut.z1 - rzut.z0 > rzut.x1 - rzut.x0 + 1e-6;
const kierunek = (id: IdWidoku, obrot: boolean): Pick<Kamera, 'az' | 'el'> => {
  const baza = obrot ? -Math.PI / 2 : 0;
  return { gora: { az: baza, el: Math.PI / 2 }, start: { az: baza + (obrot ? 0.6 : -0.6), el: 0.42 }, bok: { az: baza, el: 0 }, przod: { az: baza + Math.PI / 2, el: 0 } }[id];
};

/** Miejsce na opisy wokół rysunku, px. Na rzucie stoją tam osie i wymiary. */
const margines = (): Wolne => {
  const telefon = wolne.prawo - wolne.lewo < 600;
  if (naRzucie) return telefon ? { lewo: 108, prawo: 28, gora: 76, dol: 20 } : { lewo: 148, prawo: 48, gora: 104, dol: 48 };
  return telefon ? { lewo: 36, prawo: 28, gora: 36, dol: 24 } : { lewo: 72, prawo: 104, gora: 56, dol: 56 };
};

function kadruj(punkty: readonly Punkt[], k: Pick<Kamera, 'az' | 'el'>): Kamera {
  const { prawo, gora } = osieKamery(k);
  const [u, v] = [punkty.map((p) => iloczyn(p, prawo)), punkty.map((p) => iloczyn(p, gora))];
  const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)];
  const m = margines();
  const [szer, wys] = [wolne.prawo - wolne.lewo - m.lewo - m.prawo, wolne.dol - wolne.gora - m.gora - m.dol];
  const s = Math.max(Math.min(szer / Math.max(u1 - u0, 1), wys / Math.max(v1 - v0, 1), 90), 4);
  const zero = { x: 0, y: 0, z: 0 };
  return { ...k, s, srodek: zero, cx: wolne.lewo + m.lewo + szer / 2 - (s * (u0 + u1)) / 2, cy: wolne.gora + m.gora + wys / 2 + (s * (v0 + v1)) / 2 };
}

function kadr(k: Kamera): Kamera | null {
  const { teczka } = useTeczka.getState();
  const sily = teczka && silyStropu(teczka);
  if (!teczka || !sily?.ok || teczka.elementy.length === 0) return null;
  const b = bryly(teczka, sily, naRzucie ? 0 : 1);
  const obrot = obrocony(b.rzut);
  const { kamera } = strop();
  const { x0, x1, z0, z1 } = b.rzut;
  const punkty = naRzucie ? [{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z1 }] : b.naroza;
  return kadruj(punkty, naRzucie ? kierunek('gora', obrot) : kamera ? kierunek(kamera, obrot) : k);
}

export function pokazCalosc(odRazu = false): void {
  const k = kadr(useKamera.getState());
  if (k) jedz(k, odRazu);
}
export function patrz(kamera: IdWidoku): void {
  ustaw({ kamera });
  pokazCalosc();
}
/** Czy ktoś przybliżył albo przesunął obraz tak, że warto dać mu drogę powrotną. */
export function jestCalosc(): boolean {
  const k = useKamera.getState();
  const c = kadr(k);
  if (!c) return true;
  return k.s < 1.15 * c.s && k.s > 0.7 * c.s && Math.hypot(k.cx - c.cx, k.cy - c.cy) < 120;
}
