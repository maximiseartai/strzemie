import type { Punkt, Siatka } from '@strzemie/powierzchnie';

export type Lamana = readonly Punkt[];

const BOKI = [[0, 1], [1, 2], [2, 0]] as const;

interface NaBoku {
  readonly bok: string;
  readonly miejsce: Punkt;
}

type WTrojkacie = readonly [NaBoku, NaBoku];

function przeciecia({ x, y, trojkaty }: Pick<Siatka, 'x' | 'y' | 'trojkaty'>, wartosc: (wierzcholek: number) => number, poziom: number): WTrojkacie[] {
  const odcinki: WTrojkacie[] = [];

  for (let t = 0; t < trojkaty.length; t += 3) {
    const naBokach = BOKI.flatMap(([a, b]): NaBoku[] => {
      const [i, j] = [trojkaty[t + a]!, trojkaty[t + b]!].toSorted((p, q) => p - q) as [number, number];
      const [vi, vj] = [wartosc(i) - poziom, wartosc(j) - poziom];

      if (vi >= 0 === vj >= 0) return [];
      const s = vi / (vi - vj);

      return [{ bok: `${i}-${j}`, miejsce: { x: x[i]! + s * (x[j]! - x[i]!), y: y[i]! + s * (y[j]! - y[i]!) } }];
    });

    const [pierwszy, drugi] = naBokach;

    if (pierwszy && drugi) odcinki.push([pierwszy, drugi]);
  }

  return odcinki;
}

export function izolinia(siatka: Pick<Siatka, 'x' | 'y' | 'trojkaty'>, wartosc: (wierzcholek: number) => number, poziom: number): Lamana[] {
  const odcinki = przeciecia(siatka, wartosc, poziom);
  const przyBoku = Map.groupBy(odcinki.flatMap((o) => o.map((k) => ({ bok: k.bok, o }))), (q) => q.bok);
  const uzyte = new Set<WTrojkacie>();

  const idz = (od: NaBoku): Punkt[] => {
    const droga: Punkt[] = [];

    let { bok } = od;

    for (;;) {
      const dalej = przyBoku.get(bok)!.find((q) => !uzyte.has(q.o))?.o;

      if (!dalej) break;
      uzyte.add(dalej);
      const nastepny = dalej[0].bok === bok ? dalej[1] : dalej[0];
      droga.push(nastepny.miejsce);
      ({ bok } = nastepny);
    }

    return droga;
  };

  return odcinki.flatMap((o): Lamana[] => {
    if (uzyte.has(o)) return [];
    uzyte.add(o);
    const [a, b] = o;

    return [[...idz(a).toReversed(), a.miejsce, b.miejsce, ...idz(b)]];
  });
}

const OKRAGLE = [1, 2, 2.5, 5, 10] as const;

const NAJWYZEJ_ILE_RAZY_GESCIEJ = 1.25;

export function poziomy(najmniej: number, najwiecej: number, ile: number): number[] {
  const surowy = (najwiecej - najmniej) / ile / NAJWYZEJ_ILE_RAZY_GESCIEJ;

  if (!(surowy > 0)) return [];
  const rzad = 10 ** Math.floor(Math.log10(surowy));
  const krok = OKRAGLE.map((k) => k * rzad).find((k) => k >= surowy * (1 - 1e-9)) ?? 10 * rzad;
  const [od, dokad] = [Math.floor(najmniej / krok) + 1, Math.ceil(najwiecej / krok) - 1];

  return Array.from({ length: Math.max(0, dokad - od + 1) }, (_, i) => (od + i) * krok);
}
