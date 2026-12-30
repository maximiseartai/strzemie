/** Wspólne dla testów belek zginanych w dwóch płaszczyznach. */
import dane from '../../../research/dane/przyklady-trzy-plaszczyzny.json' with { type: 'json' };
import daneNM from '../../../research/dane/przyklady-nm-sprezenie.json' with { type: 'json' };
import { expect } from 'vitest';
import { zbudujModel, type Model, type Obciazenie, type Projekt, type Przekroj } from '../src/index.ts';
import { betonUkosny, type MaterialyGraniczne, type PrzekrojUkosny } from '../src/przekroj/ukosnie.ts';
import { swobodna } from './pomoc.ts';

export type Liczby = Record<string, number>;
/** Dane wejściowe przykładów mają różne kształty, więc typ podaje ten, kto czyta. */
export type Dane = <T = number>(nazwa: string) => T;
interface Przyklad { id: string; dane: Record<string, unknown>; wynik_zrodla: Liczby }

const znajdz = (lista: unknown, id: string): Przyklad => (lista as Przyklad[]).find((p) => p.id === id)!;
/** Opublikowany przykład z research/17 albo research/11. */
export const przyklad = (id: string): { d: Dane; w: Liczby } => {
  const p = znajdz(dane.przyklady, id) ?? znajdz(daneNM.przyklady, id);
  return { d: <T>(nazwa: string) => p.dane[nazwa] as T, w: p.wynik_zrodla };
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

export const materialy = (fck: number, fyk: number, gammaC = 1.5, z: Partial<MaterialyGraniczne> = {}): MaterialyGraniczne =>
  ({ fcd: fck / gammaC, epsC2: 0.002, epsCu2: 0.0035, n: 2, fyd: fyk / 1.15, Es: 200_000, ...z });

/** Obciążenie z kierunkiem. */
export const wKierunku = (o: Obciazenie, kierunek: { kat?: number; pochylenie?: number; wysokosc?: number; obustronne?: boolean }): Obciazenie => ({ ...o, ...kierunek }) as Obciazenie;
