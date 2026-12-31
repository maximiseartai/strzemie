import { readFileSync } from 'node:fs';
import { kolejka, zadanieZTekstu, type Wariant, type Zadanie } from '../src/index.ts';

export type Temat = 'gerbera' | 'teowa' | 'zebro';

export const NAZWY_TEMATOW = ['gerbera', 'teowa', 'zebro'] as const satisfies readonly Temat[];

export function temat(nazwa: Temat): Zadanie {
  const w = zadanieZTekstu(readFileSync(`${import.meta.dirname}/tematy/${nazwa}.zadanie.json`, 'utf8'));

  if (!w.ok) throw new Error(w.powod);

  return w.zadanie;
}

export function warianty(z: Zadanie, ile: number): readonly Wariant[] {
  const k = kolejka(z);
  k.doNumeru(ile);

  return k.warianty;
}
