/** Krótkie zapisy wymiarów i sił, te same w wierszach danych, na rysunkach i dla czytnika. */
import type { WspolczynnikiGruntu } from '@strzemie/silnik';
import { WSPOLCZYNNIKI_GRUNTU_PL } from '@strzemie/silnik';
import { liczba, zapis, zJednostka } from '../format.ts';
import { ksztalt, type Bryla, type Slup } from './model.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export const metry = (v: number): string => zapis(v, Math.abs(v * 10 - Math.round(v * 10)) < 1e-6 ? 1 : 2);
export const mpa = (v: number): string => `${zapis(v, 2)}\u202fMPa`;
/** Tylko te kierunki, w których siła naprawdę jest odsunięta. */
export const opisMimosrodu = (e: { L: number; B: number }, lawa: boolean): string => {
  const kierunki = (['L', 'B'] as const).filter((q) => (!lawa || q === 'B') && Math.abs(e[q]) >= 0.005);
  return kierunki.length === 0 ? 'e = 0' : kierunki.map((q) => `e${lawa ? '' : `\u00a0${q}`} = ${metry(e[q])}\u202fm`).join(', ');
};
export const wymiary = ({ stopnie, ...b }: Bryla): string => {
  const { L, B } = wymagane(stopnie[0], 'stopień swobody');
  const h = stopnie.reduce((s, p) => s + p.h, 0);
  return ksztalt({ stopnie, ...b }) === 'lawa' ? `${metry(B)}\u00a0×\u00a0${metry(h)}\u202fm` : `${metry(L)}\u00a0×\u00a0${metry(B)}\u00a0×\u00a0${metry(h)}\u202fm`;
};
export const opisSlupa = (s: Slup): string => (s.ksztalt === 'kolo' ? `⌀${zJednostka(s.srednica, 'wymiar')}` : `${liczba(s.L, 'wymiar')}\u00a0×\u00a0${zJednostka(s.B, 'wymiar')}`);

export const NAZWY_WSPOLCZYNNIKOW: Record<keyof WspolczynnikiGruntu, string> = {
  gammaRv: 'Nośność gruntu', gammaRh: 'Przesuw', gammaGstb: 'Obrót, stałe utrzymujące', gammaGdst: 'Obrót, stałe przewracające', gammaQdst: 'Obrót, zmienne przewracające',
};
export const WSPOLCZYNNIKI = Object.keys(WSPOLCZYNNIKI_GRUNTU_PL) as (keyof WspolczynnikiGruntu)[];
