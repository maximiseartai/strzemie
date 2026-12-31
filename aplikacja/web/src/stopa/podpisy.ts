import { zJednostka } from '../format.ts';
import { osieKamery, type Kamera, type Px } from '../kamera/rzut.ts';
import type { PodpisWMiejscu } from '../ui/etykiety.ts';
import { glebokoscNacisku, naciskWPunkcie, type Obraz } from './przestrzen.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface PodpisNacisku extends PodpisWMiejscu {
  klucz: string;
  zle: boolean;
}

interface Wykres {
  o: Obraz;
  k: Kamera;
  E: (x: number, y: number, z: number) => Px;
  skala: number;
}

export const patrzyZGory = (k: Kamera): boolean => Math.cos(k.el) < 0.15;

export const dolWykresu = ({ o, k, E, skala }: Wykres) => (L: number, B: number, sigma: number): Px => {
  const [x, y] = E(L, 0, B);

  return [x, y + k.s * Math.cos(k.el) * glebokoscNacisku(o, skala)(sigma)];
};

export function widoczneNaroze({ stopa: { stopnie } }: Obraz, k: Kamera): readonly [L: number, B: number] {
  const { oko } = osieKamery(k);
  const { L, B } = wymagane(stopnie[0], 'stopień swobody');

  return [((oko.x >= 0 ? 1 : -1) * L) / 2, ((oko.z >= 0 ? 1 : -1) * B) / 2];
}

export function podpisyNacisku(wykres: Wykres, najnizej = Infinity): PodpisNacisku[] {
  const { o, k } = wykres;
  const { odpor, granica } = o;

  if (!odpor) return [];
  const [a, b] = widoczneNaroze(o, k);
  const widoczne = [{ L: a, B: b }, { L: -a, B: b }, { L: a, B: -b }].map((q) => ({ ...q, sigma: naciskWPunkcie(odpor, q) }));
  const najwiekszy = widoczne.reduce((x, y) => (y.sigma > x.sigma ? y : x));
  const najmniejszy = widoczne.reduce((x, y) => (y.sigma < x.sigma ? y : x));
  const liczby = najwiekszy.sigma - najmniejszy.sigma < 1 ? [wymagane(widoczne[0], 'widoczna pozycja')] : [najwiekszy, ...(najmniejszy.sigma > 1 ? [najmniejszy] : [])];

  return liczby.map((q) => {
    const [x, y] = dolWykresu(wykres)(q.L, q.B, q.sigma);

    return { klucz: `${q.L}/${q.B}`, x, y: Math.min(y + (patrzyZGory(k) ? -6 : 18), najnizej), tekst: zJednostka(q.sigma, 'nacisk'), kotwica: 'middle', zle: granica !== null && q.sigma > granica };
  });
}
