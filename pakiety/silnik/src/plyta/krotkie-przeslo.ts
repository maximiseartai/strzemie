import { zamocowana } from '../podpory.ts';
import type { Podpora } from '../schemat.ts';
import type { Plyta } from './schemat.ts';

const BELKA_OD = 3;

const PLYTA_OD = 5;

export type Uklad = 'jedno' | 'skrajne' | 'srodkowe' | 'wspornik';

interface WzorRamienia {
  readonly wysoka: number;
  readonly smukla: { readonly udzial: number; readonly odejmowana: number };
}

export const RAMIE: Readonly<Record<Exclude<Uklad, 'wspornik'>, WzorRamienia>> = {
  jedno: { wysoka: 0.6, smukla: { udzial: 0.3, odejmowana: 3 } },
  skrajne: { wysoka: 0.45, smukla: { udzial: 0.5, odejmowana: 1.9 } },
  srodkowe: { wysoka: 0.4, smukla: { udzial: 0.5, odejmowana: 1.8 } },
};

export const WSPORNIK = { wysoki: 0.85, zDlugosci: 0.65, zGrubosci: 0.1 } as const;

interface MiejsceRamienia {
  readonly h: number;
  readonly L: number;
  readonly uklad: Uklad;
}

export function ramieTarczy({ h, L, uklad }: MiejsceRamienia): number {
  if (uklad === 'wspornik') return h >= 2 * L ? WSPORNIK.wysoki * L : WSPORNIK.zDlugosci * L + WSPORNIK.zGrubosci * h;
  const { wysoka, smukla: { udzial, odejmowana } } = RAMIE[uklad];

  return h >= L ? wysoka * L : udzial * h * (odejmowana - h / L);
}

export interface Brzeg {
  readonly podpora: Podpora;
  readonly znak: 1 | -1;
  readonly uklad: Uklad;
  readonly L: number;
}

export interface Czesc {
  readonly od: number;
  readonly do: number;
  readonly L: number;
  readonly uklad: Uklad;
  readonly brzegi: readonly Brzeg[];
}

const wystaje = ({ szerokosc }: Podpora, wysieg: number): boolean => wysieg * 1000 > szerokosc / 2 + 1;

const ukladPrzesla = (ciaglychKoncow: number): Uklad => (ciaglychKoncow === 0 ? 'jedno' : ciaglychKoncow === 1 ? 'skrajne' : 'srodkowe');

export function czesciPlyty({ belka }: Pick<Plyta, 'belka'>): Czesc[] {
  const od = belka.podpory.toSorted((a, b) => a.x - b.x);
  const [pierwsza, ostatnia] = [od.at(0), od.at(-1)];
  const przesla = od.slice(1).map((prawa, i) => ({ lewa: od[i] ?? prawa, prawa }));
  const ciagla = (p: Podpora): boolean => zamocowana(p) || (p !== pierwsza && p !== ostatnia) || (p === pierwsza && wystaje(p, p.x)) || (p === ostatnia && wystaje(p, belka.dlugosc - p.x));
  const dlugosc = ({ lewa, prawa }: (typeof przesla)[number]): number => 1000 * (prawa.x - lewa.x);

  const sasiednie = (p: Podpora): number => {
    const obok = przesla.filter(({ lewa, prawa }) => lewa === p || prawa === p).map(dlugosc);

    return obok.reduce((s, l) => s + l, 0) / obok.length;
  };

  const nadPodpora = (p: Podpora): Uklad => (p !== pierwsza && p !== ostatnia && (p === od.at(1) || p === od.at(-2)) ? 'skrajne' : 'srodkowe');

  const wsporniki = [pierwsza && { p: pierwsza, znak: -1 as const, wysieg: pierwsza.x }, ostatnia && { p: ostatnia, znak: 1 as const, wysieg: belka.dlugosc - ostatnia.x }]
    .flatMap((w): Czesc[] => (w && wystaje(w.p, w.wysieg) ? [{
      od: w.znak < 0 ? 0 : w.p.x, do: w.znak < 0 ? w.p.x : belka.dlugosc, L: 1000 * w.wysieg, uklad: 'wspornik', brzegi: [{ podpora: w.p, znak: w.znak, uklad: 'wspornik', L: 1000 * w.wysieg }],
    }] : []));

  return [...przesla.map((q): Czesc => ({
    od: q.lewa.x, do: q.prawa.x, L: dlugosc(q), uklad: ukladPrzesla([q.lewa, q.prawa].filter(ciagla).length),
    brzegi: [{ podpora: q.lewa, znak: 1, uklad: nadPodpora(q.lewa), L: sasiednie(q.lewa) }, { podpora: q.prawa, znak: -1, uklad: nadPodpora(q.prawa), L: sasiednie(q.prawa) }],
  })), ...wsporniki].filter((c) => c.L > 0);
}

export const proporcja = ({ L, uklad }: Czesc, h: number): number => ((uklad === 'wspornik' ? 2 : 1) * L) / h;

export const krotkieCzesci = (plyta: Pick<Plyta, 'belka' | 'grubosc'>): Czesc[] => czesciPlyty(plyta).filter((c) => proporcja(c, plyta.grubosc) < BELKA_OD - 1e-9);

export const krotszeNizPlyta = (plyta: Pick<Plyta, 'belka' | 'grubosc'>): Czesc[] => czesciPlyty(plyta).filter((c) => c.uklad !== 'wspornik' && proporcja(c, plyta.grubosc) < PLYTA_OD - 1e-9);


export const nazwaCzesci = ({ uklad, brzegi }: Pick<Czesc, 'uklad' | 'brzegi'>): string =>
  (uklad === 'wspornik' ? `Wspornik za podporą ${brzegi[0]?.podpora.id ?? ''}` : `Przęsło ${brzegi.map((b) => b.podpora.id).join('–')}`);
