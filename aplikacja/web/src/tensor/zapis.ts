import { tex4 } from '@strzemie/metody';
import { OSIE, skladowa, type Skladowa, type Tensor, type Wektor3, type Wielomian } from '@strzemie/silnik';

export const liczbaTex = (v: number): string => (v < 0 ? `(${tex4(v)})` : tex4(v));

export const macierzWpisow = (wpis: (s: Skladowa, i: number, j: number) => string): string =>
  `\\begin{bmatrix}${OSIE.map((i) => OSIE.map((j) => wpis(skladowa(i, j), i, j)).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;

export const tensorTex = (t: Tensor, razy = 1): string => macierzWpisow((s) => tex4(razy * t[s]));

export const kolumnaTex = (v: Wektor3): string => `\\begin{bmatrix}${v.map((q) => tex4(q)).join(' \\\\ ')}\\end{bmatrix}`;

export function wielomianTex(w: Wielomian): string {
  if (w.length === 0) return '0';

  return w.map(({ wspolczynnik, potegi }, nr) => {
    const zmienne = potegi.map((p, os) => (p === 0 ? '' : `x_${os + 1}${p === 1 ? '' : `^{${p}}`}`)).join('');
    const modul = Math.abs(wspolczynnik);
    const liczba = modul === 1 && zmienne ? '' : tex4(modul);
    const znak = wspolczynnik < 0 ? '-' : nr === 0 ? '' : '+';

    return `${znak}${liczba}${zmienne}`;
  }).join(' ');
}
