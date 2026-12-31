import type { SprawdzenieRachunku } from '@strzemie/silnik';
import { policzBelkeStalowa } from './belka-stalowa.ts';
import { policzBelkeUkladu } from './belka.ts';
import type { ElementPretow, Uklad } from './schemat.ts';
import { policzSlupUkladu } from './slup.ts';
import type { WynikElementu } from './zuzycie-sil.ts';

type SprawdzeniaElementu = WynikElementu<{ sprawdzenia: readonly Pick<SprawdzenieRachunku, 'id' | 'wytezenie'>[] }>;

type RachunekElementu = (u: Uklad, idElementu: string) => SprawdzeniaElementu;

export const RACHUNKI_ELEMENTOW = {
  belka: policzBelkeUkladu, belkaStalowa: policzBelkeStalowa,
  slup: (u, id) => {
    const w = policzSlupUkladu(u, id);

    return w.ok ? { ...w, sprawdzenia: w.wynik.sprawdzenia } : w;
  },
} as const satisfies Record<ElementPretow['rodzaj'], RachunekElementu>;
