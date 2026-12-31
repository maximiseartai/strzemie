import { RODZAJE_PODPOR, zbierzStrop, type Podpora, type Strop, type ZebranyStrop } from '@strzemie/silnik';
import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { dlugoscCiagu } from './model.ts';

type ZeStropu = Extract<ObciazenieUkladu, { rodzaj: 'liniowe' }>;

export interface StropRamy {
  readonly strop: Strop;
  readonly prety: ReadonlySet<string>;
  readonly obciazenia: readonly ZeStropu[];
}

type BelkaStropu = Parameters<typeof zbierzStrop>[1];

const RESZTA = 1e-6;

const naKoncu = (id: string, x: number): Podpora => ({ id, x, wiezy: RODZAJE_PODPOR.przegubowaPrzesuwna.wiezy, blokujeSkrecanie: true, szerokosc: 0, osiadanie: 0 });

export function belkaNaCiagu(u: Uklad, prety: readonly string[]): BelkaStropu {
  const dlugosc = dlugoscCiagu(u, prety);

  return { dlugosc, podpory: [naKoncu('A', 0), naKoncu('B', dlugosc)] };
}

export const zebraneZeStropu = (u: Uklad, prety: readonly string[], strop: Strop): ZebranyStrop => zbierzStrop(strop, belkaNaCiagu(u, prety));

function zgodneZWarstwami(u: Uklad, strop: Strop, obciazenia: readonly ZeStropu[]): ZeStropu[] {
  const takieSame = (o: ZeStropu, q: number): boolean => Math.abs(q - zebraneZeStropu(u, o.prety, strop)[o.zeStropu!.czesc]) < RESZTA;

  if (strop.rozklad.rodzaj === 'pasmo') return obciazenia.filter((o) => takieSame(o, o.q1) && takieSame(o, o.q2));

  return (['stale', 'zmienne'] as const).flatMap((czesc) => {
    const wCzesci = obciazenia.filter((o) => o.zeStropu!.czesc === czesc);
    const [pierwsze] = wCzesci;

    return pierwsze && takieSame(pierwsze, Math.max(...wCzesci.flatMap((o) => [o.q1, o.q2]))) ? wCzesci : [];
  });
}

export function stropyRamy(u: Uklad): StropRamy[] {
  const zeStropu = u.obciazenia.filter((o): o is ZeStropu => o.rodzaj === 'liniowe' && o.zeStropu !== undefined);

  const wedlugTresci = Map.groupBy(zeStropu, (o) => {
    const { id: _, ...tresc } = o.zeStropu!.strop;

    return JSON.stringify([tresc, zebraneZeStropu(u, o.prety, o.zeStropu!.strop)]);
  });

  return [...wedlugTresci.values()].flatMap((lista) => {
    const { strop } = lista[0]!.zeStropu!;
    const obciazenia = zgodneZWarstwami(u, strop, lista);

    return obciazenia.some((o) => o.zeStropu!.czesc === 'stale') ? [{ strop, obciazenia, prety: new Set(obciazenia.flatMap((o) => o.prety)) }] : [];
  });
}
