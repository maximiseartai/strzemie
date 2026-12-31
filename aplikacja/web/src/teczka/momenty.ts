import type { MomentObiemaMetodami } from '@strzemie/silnik';

export type WierszMomentow = Pick<MomentObiemaMetodami, 'nazwa' | 'rodzaj' | 'sprezysty' | 'wyrownany'>;

const LICZBA_MNOGA: Record<MomentObiemaMetodami['rodzaj'], string> = { przeslo: 'Przęsła', podpora: 'Podpory', goraPrzesla: 'Przęsła' };
const KONIEC: Record<MomentObiemaMetodami['rodzaj'], string> = { przeslo: '', podpora: '', goraPrzesla: ', góra' };
const TAKIE_SAME = 5e-3;

const oznaczenie = (nazwa: string): string => nazwa.replace(/, góra$/, '').split(' ')[1]!;
const wymien = (co: readonly string[]): string => (co.length < 2 ? co.join('') : `${co.slice(0, -1).join(', ')} i ${co.at(-1)}`);
const takie = (a: number, b: number): boolean => Math.abs(a - b) < TAKIE_SAME;

export function jednakoweMomenty(miejsca: readonly MomentObiemaMetodami[]): WierszMomentow[] {
  const grupy: { m: MomentObiemaMetodami; nazwy: string[] }[] = [];
  for (const m of miejsca) {
    const grupa = grupy.find((g) => g.m.rodzaj === m.rodzaj && takie(g.m.sprezysty, m.sprezysty) && takie(g.m.wyrownany, m.wyrownany));
    if (grupa) grupa.nazwy.push(m.nazwa);
    else grupy.push({ m, nazwy: [m.nazwa] });
  }
  return grupy.map(({ m, nazwy }) => ({ ...m, nazwa: nazwy.length === 1 ? m.nazwa : `${LICZBA_MNOGA[m.rodzaj]} ${wymien(nazwy.map(oznaczenie))}${KONIEC[m.rodzaj]}` }));
}

export const najwiekszeMomenty = (wiersze: readonly WierszMomentow[]): WierszMomentow[] =>
  (['przeslo', 'podpora', 'goraPrzesla'] as const).flatMap((rodzaj) => {
    const takie = wiersze.filter((w) => w.rodzaj === rodzaj);
    return takie.length > 0 ? [takie.reduce((a, b) => (b.sprezysty > a.sprezysty ? b : a))] : [];
  });
