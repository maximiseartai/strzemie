import type { Model } from './model.ts';
import { zamocowana, type Podpora } from './podpory.ts';
import { geometriaPrzekroju } from './przekroj/geometria.ts';
import type { Plyta } from './plyta/schemat.ts';
import type { Projekt } from './schemat.ts';

export type OsPodpory = 'teoretyczna' | 'srodek';

export interface Oparcie {
  podpora: Podpora;
  belkaBiegnieTylkoW: 1 | -1 | null;
  doOsiTeoretycznej_m: number;
  odOsiDoLica_m: number;
  lico_m: Readonly<Record<1 | -1, number>>;
  krawedzie_m: readonly [number, number];
}

const NA_ZAOKRAGLENIE_M = 1e-9;

function oparciePodpory({ dlugosc }: Pick<Projekt['belka'], 'dlugosc'>, h: number, podpora: Podpora, os: OsPodpory): Oparcie {
  const { x } = podpora;
  const t = podpora.szerokosc / 1000;
  const osSkrajnej = os === 'srodek' ? t / 2 : Math.min(h / 1000, t) / 2;
  const zaOsia = t - osSkrajnej + NA_ZAOKRAGLENIE_M;
  const belkaBiegnieTylkoW = x <= zaOsia ? 1 : dlugosc - x <= zaOsia ? -1 : null;
  const doOsiTeoretycznej_m = belkaBiegnieTylkoW === null ? t / 2 : osSkrajnej;
  const przekrojKrytycznyWOsi = belkaBiegnieTylkoW !== null && zamocowana(podpora);
  const odOsiDoLica_m = przekrojKrytycznyWOsi ? 0 : doOsiTeoretycznej_m;
  const lico_m = { 1: x + odOsiDoLica_m, [-1]: x - odOsiDoLica_m } as Oparcie['lico_m'];
  const lewa = belkaBiegnieTylkoW === -1 ? lico_m[-1] : lico_m[1] - t;

  return { podpora, belkaBiegnieTylkoW, doOsiTeoretycznej_m, odOsiDoLica_m, lico_m, krawedzie_m: [lewa, lewa + t] };
}

export const oparcieWModelu = ({ projekt: { belka }, geometria: { h }, osPodpor }: Pick<Model, 'projekt' | 'geometria' | 'osPodpor'>, podpora: Podpora): Oparcie =>
  oparciePodpory(belka, h, podpora, osPodpor);

export const oparcieWProjekcie = ({ belka, przekroj }: Pick<Projekt, 'belka' | 'przekroj'>, podpora: Podpora): Oparcie =>
  oparciePodpory(belka, geometriaPrzekroju(przekroj).h, podpora, 'teoretyczna');

export function nachodzacePodpory(podpory: readonly Podpora[], oparcie: (s: Podpora) => Pick<Oparcie, 'krawedzie_m'>): { lewa: Podpora; prawa: Podpora } | null {
  const kolejno = podpory.toSorted((a, b) => a.x - b.x);

  for (const [i, prawa] of kolejno.slice(1).entries()) {
    const lewa = kolejno[i];

    if (lewa && lewa.szerokosc + prawa.szerokosc > 0 && oparcie(lewa).krawedzie_m[1] >= oparcie(prawa).krawedzie_m[0]) return { lewa, prawa };
  }

  return null;
}

export const oparcieWPlycie = ({ belka, grubosc }: Pick<Plyta, 'belka' | 'grubosc'>, podpora: Podpora): Oparcie => oparciePodpory(belka, grubosc, podpora, 'srodek');
