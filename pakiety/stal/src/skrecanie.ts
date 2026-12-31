import { wymagane } from '@strzemie/silnik/wspolne';
import { E_MPA, G_MPA } from './gatunki.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export interface OdcinekSkrecania {
  od: number;
  do: number;
  T: (x: number) => number;
}

export type KoniecPrzySpaczeniu = 'swobodny' | 'zablokowany';

export interface SkrecaniePreta {
  odcinki: readonly OdcinekSkrecania[];
  konce: readonly [KoniecPrzySpaczeniu, KoniecPrzySpaczeniu];
}

export interface PunktSkrecania {
  x: number;
  swobodne: number;
  spaczeniowe: number;
  bimoment: number;
  obrot: number;
}

const ELEMENTOW_W_ODCINKU = 60;

function rozwiazTrojprzekatniowy(przekatna: readonly number[], obok: readonly number[], prawa: readonly number[]): number[] {
  const [c, d]: [number[], number[]] = [[], []];

  for (const [i, a] of przekatna.entries()) {
    const [nizej, poprzedniC, poprzedniD] = i === 0 ? [0, 0, 0] : [obok[i - 1] ?? 0, c[i - 1] ?? 0, d[i - 1] ?? 0];
    const mianownik = a - nizej * poprzedniC;
    c.push((obok[i] ?? 0) / mianownik);
    d.push(((prawa[i] ?? 0) - nizej * poprzedniD) / mianownik);
  }

  const x: number[] = [];

  for (const [k, v] of d.toReversed().entries()) x.push(v - (c[d.length - 1 - k] ?? 0) * (x[k - 1] ?? 0));

  return x.toReversed();
}

interface Element {
  x0: number;
  l: number;
  T0: number;
  T1: number;
}

const elementy = (odcinki: readonly OdcinekSkrecania[]): Element[] => odcinki.flatMap(({ od, do: dokad, T }) => {
  const l = (dokad - od) / ELEMENTOW_W_ODCINKU;

  return Array.from({ length: ELEMENTOW_W_ODCINKU }, (_, i) => ({ x0: od + i * l, l, T0: T(od + i * l), T1: T(od + (i + 1) * l) }));
});

function samoSwobodne(It: number, lista: readonly Element[]): PunktSkrecania[] {
  let obrot = 0;

  return lista.flatMap(({ x0, l, T0, T1 }): PunktSkrecania[] => {
    const poczatek = obrot;
    obrot += ((T0 + T1) * l) / (2 * G_MPA * It);

    return [{ x: x0, swobodne: T0, spaczeniowe: 0, bimoment: 0, obrot: poczatek }, { x: x0 + l, swobodne: T1, spaczeniowe: 0, bimoment: 0, obrot }];
  });
}

function zeSpaczeniem({ It, Iw }: Pick<PrzekrojDwuteowy, 'It' | 'Iw'>, lista: readonly Element[], konce: SkrecaniePreta['konce']): PunktSkrecania[] {
  const kappa2 = (G_MPA * It) / (E_MPA * Iw);
  const n = lista.length + 1;
  const [przekatna, obok, prawa] = [Array.from({ length: n }, () => 0), Array.from({ length: n - 1 }, () => 0), Array.from({ length: n }, () => 0)];

  for (const [i, { l, T0, T1 }] of lista.entries()) {
    const srednie = (T0 + T1) / 2;
    przekatna[i] = (przekatna[i] ?? 0) + 1 / l + (kappa2 * l) / 3;
    przekatna[i + 1] = 1 / l + (kappa2 * l) / 3;
    obok[i] = (kappa2 * l) / 6 - 1 / l;
    prawa[i] = (prawa[i] ?? 0) - srednie;
    prawa[i + 1] = srednie;
  }

  for (const [koniec, wezel, sasiad] of [[konce[0], 0, 0], [konce[1], n - 1, n - 2]] as const) {
    if (koniec === 'zablokowany') continue;
    przekatna[wezel] = 1;
    obok[sasiad] = 0;
    prawa[wezel] = 0;
  }

  const B = rozwiazTrojprzekatniowy(przekatna, obok, prawa);
  let obrot = 0;

  const punkty = lista.flatMap(({ x0, l, T0, T1 }, i): PunktSkrecania[] => {
    const [B0, B1] = [wymagane(B[i], 'bimoment'), wymagane(B[i + 1], 'bimoment')];
    const spaczeniowe = (B1 - B0) / l;
    const poczatek = obrot;
    obrot += (((T0 + T1) / 2 - spaczeniowe) * l) / (G_MPA * It);

    return [{ x: x0, swobodne: T0 - spaczeniowe, spaczeniowe, bimoment: B0, obrot: poczatek }, { x: x0 + l, swobodne: T1 - spaczeniowe, spaczeniowe, bimoment: B1, obrot }];
  });

  return punkty;
}

export function rozdzielSkrecanie(p: Pick<PrzekrojDwuteowy, 'It' | 'Iw'>, { odcinki, konce }: SkrecaniePreta): PunktSkrecania[] {
  const lista = elementy(odcinki);
  const punkty = p.Iw === 0 ? samoSwobodne(p.It, lista) : zeSpaczeniem(p, lista, konce);
  const calosc = wymagane(punkty.at(-1), 'koniec pręta');

  return punkty.map((q) => ({ ...q, obrot: q.obrot - (calosc.obrot * q.x) / calosc.x }));
}
