/** Wspólne dla testów belek zginanych w dwóch płaszczyznach. */
import dane from './dane/przyklady-trzy-plaszczyzny.json' with { type: 'json' };
import daneNM from './dane/przyklady-nm-sprezenie.json' with { type: 'json' };
import { expect } from 'vitest';
import { z } from 'zod';
import { zbudujModel, type Model, type Obciazenie, type Projekt, type Przekroj } from '../src/index.ts';
import { betonUkosny, type MaterialyGraniczne, type PrzekrojUkosny } from '../src/przekroj/ukosnie.ts';
import { swobodna } from './pomoc.ts';

export type Liczby = Record<string, number>;
export interface DanePrzykladu {
  readonly d: (nazwa: string) => number;
  readonly zlozone: <T>(nazwa: string, schemat: z.ZodType<T>) => T;
  readonly w: Liczby;
}

const zPunkt = z.tuple([z.number(), z.number()]);

export const zPunkty = z.array(zPunkt);

export const zPunktyZNazwa = z.record(z.string(), zPunkt);

export const zPrety = z.array(z.object({ y: z.number(), z: z.number(), A_s: z.number() }));

export const zPretyWTrojkach = z.array(z.tuple([z.number(), z.number(), z.number()]));

export const zLiczbaAlboZero = z.number().default(0);

export const zUkladPretow = z.array(z.object({ y: z.number(), z: z.number(), udzial: z.number() }));

const zPrzyklad = z.object({ dane: z.record(z.string(), z.unknown()), wynik_zrodla: z.record(z.string(), z.number()) });

const PRZYKLADY = new Map([...dane.przyklady, ...daneNM.przyklady].map((p) => [p.id, zPrzyklad.parse(p)]));

/** Opublikowany przykład z research/17 albo research/11. */
export const przyklad = (id: string): DanePrzykladu => {
  const p = PRZYKLADY.get(id);

  if (!p) throw new Error(`Nie ma przykładu ${id}.`);

  return { d: (nazwa) => z.number().parse(p.dane[nazwa]), zlozone: (nazwa, schemat) => schemat.parse(p.dane[nazwa]), w: p.wynik_zrodla };
};
export const { badania } = dane;

/** Odchyłka względna od wartości ze źródła, w procentach. */
export function zgodne(wartosc: number, zrodlo: number, procent: number, opis = ''): void {
  expect(Math.abs(wartosc / zrodlo - 1) * 100, `${opis}: ${wartosc} wobec ${zrodlo}`).toBeLessThanOrEqual(procent);
}

export const max = (t: ArrayLike<number>): number => Array.from(t).reduce((m, v) => Math.max(m, v), -Infinity);
export const min = (t: ArrayLike<number>): number => Array.from(t).reduce((m, v) => Math.min(m, v), Infinity);

/** Model z podanym przekrojem i belką 6 m, do sprawdzania samego przekroju. */
export const modelZ = (przekroj: Przekroj, zmien: (p: Projekt) => void = () => {}): Model =>
  zbudujModel(swobodna(6, [], (p) => { p.przekroj = przekroj; zmien(p); }));

/** Przekrój z prętami podanymi od spodu i od osi środnika. */
export const zPretami = (model: Model, prety: readonly { y: number; z: number; A_s: number }[]): PrzekrojUkosny => ({
  ...betonUkosny(model.geometria), prety: prety.map((p) => ({ y: p.y - model.geometria.yc, z: p.z - model.geometria.zc, As: p.A_s, trzymany: true })),
});

export const materialy = (fck: number, fyk: number, gammaC = 1.5, zmiana: Partial<MaterialyGraniczne> = {}): MaterialyGraniczne =>
  ({ fcd: fck / gammaC, epsC2: 0.002, epsCu2: 0.0035, n: 2, fyd: fyk / 1.15, Es: 200_000, ...zmiana });

/** Obciążenie z kierunkiem. */
export const wKierunku = (o: Obciazenie, kierunek: { kat?: number; pochylenie?: number; wysokosc?: number; obustronne?: boolean }): Obciazenie => ({ ...o, ...kierunek });
