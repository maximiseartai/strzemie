import type { Krok, Sprawdzenie } from './wyniki.ts';

interface Norma {
  readonly znak: string;
  readonly status?: string;
}

export const NORMY = {
  'EC0:2004': { znak: 'PN-EN 1990:2004' },
  'EC1-1-1:2004': { znak: 'PN-EN 1991-1-1:2004' },
  'EC1-1-2:2006': { znak: 'PN-EN 1991-1-2:2006' },
  'EC1-1-3:2005': { znak: 'PN-EN 1991-1-3:2005' },
  'EC1-1-4:2008': { znak: 'PN-EN 1991-1-4:2008' },
  'EC2-1-1:2008': { znak: 'PN-EN 1992-1-1:2008', status: 'wycofana 17.05.2024, dopuszczalna do 31.03.2028' },
  'EC2-1-2:2008': { znak: 'PN-EN 1992-1-2:2008' },
  'EC3-1-1:2006': { znak: 'PN-EN 1993-1-1:2006', status: 'wycofana 10.10.2024, dopuszczalna do 31.03.2028' },
  'EC3-1-5:2008': { znak: 'PN-EN 1993-1-5:2008' },
  'EC3-1-8:2006': { znak: 'PN-EN 1993-1-8:2006', status: 'wycofana 17.11.2025, dopuszczalna do 31.03.2028' },
  'EC3-6:2009': { znak: 'PN-EN 1993-6:2009' },
  'EC5-1-1:2010': { znak: 'PN-EN 1995-1-1:2010' },
  'EC7-1:2008': { znak: 'PN-EN 1997-1:2008' },
  'PN-B-03020:1981': { znak: 'PN-81/B-03020' },
} as const satisfies Record<string, Norma>;

export type IdNormy = keyof typeof NORMY;

export type Zrodlo = { norma: IdNormy } | { norma: null; skad: 'mechanika' | 'wlasne' | 'literatura' | 'nieznane' };

export type ZeZrodlem<T extends { punkt: string }> = T & Zrodlo;

export type KrokZeZrodlem = ZeZrodlem<Krok>;

export type SprawdzenieZeZrodlem = ZeZrodlem<Sprawdzenie>;

export const Z_MECHANIKI = { punkt: '', norma: null, skad: 'mechanika' } as const satisfies { punkt: string } & Zrodlo;

const WLASNY_NUMER = /^(?:\d+\.|NA\.\d|[A-J]\.\d|zał\. |załącznik |tabl\. |rys\. )/u;

const NAZWANE: readonly (readonly [RegExp, Zrodlo])[] = [
  [/^(?:EC0|(?:PN-)?EN 1990)\b/u, { norma: 'EC0:2004' }],
  [/^PN-EN 1991-1-1\b/u, { norma: 'EC1-1-1:2004' }],
  [/^PN-EN 1991-1-2\b/u, { norma: 'EC1-1-2:2006' }],
  [/^PN-EN 1991-1-3\b/u, { norma: 'EC1-1-3:2005' }],
  [/^PN-EN 1991-1-4\b/u, { norma: 'EC1-1-4:2008' }],
  [/^EC2\b/u, { norma: 'EC2-1-1:2008' }],
  [/^(?:PN-)?EN 1992-1-2\b/u, { norma: 'EC2-1-2:2008' }],
  [/^(?:PN-)?EN 1993-1-5\b/u, { norma: 'EC3-1-5:2008' }],
  [/^(?:PN-)?EN 1993-1-8\b/u, { norma: 'EC3-1-8:2006' }],
  [/^(?:PN-)?EN 1993-6\b/u, { norma: 'EC3-6:2009' }],
  [/^(?:EC3|(?:PN-)?EN 1993-1-1)\b/u, { norma: 'EC3-1-1:2006' }],
  [/^(?:EC5|(?:PN-)?EN 1995-1-1)\b/u, { norma: 'EC5-1-1:2010' }],
  [/^EC7\b/u, { norma: 'EC7-1:2008' }],
  [/^PN-81\/B-03020\b/u, { norma: 'PN-B-03020:1981' }],
  [/^(?:P\. Mark|Wood|ENV 1992-1-1|NCCI SN003a|tablice belek ciągłych)\b/u, { norma: null, skad: 'literatura' }],
  [/^(?:przyjęcie własne|zasada z zajęć|metoda fundamentu zastępczego)/u, { norma: null, skad: 'wlasne' }],
];

export function zrodloPunktu(punkt: string, swoja: IdNormy | null): Zrodlo {
  if (punkt === '') return { norma: Z_MECHANIKI.norma, skad: Z_MECHANIKI.skad };

  if (swoja !== null && WLASNY_NUMER.test(punkt)) return { norma: swoja };

  return NAZWANE.find(([poczatek]) => poczatek.test(punkt))?.[1] ?? { norma: null, skad: 'nieznane' };
}

const maZrodlo = <T extends { punkt: string }>(t: T): t is ZeZrodlem<T> => 'norma' in t;

export function zeZrodlem<T extends { punkt: string }>(swoja: IdNormy | null, t: T): ZeZrodlem<T> {
  return maZrodlo(t) ? t : Object.assign(t, zrodloPunktu(t.punkt, swoja));
}

export const wgNormy = <T extends { punkt: string }>(swoja: IdNormy | null, lista: readonly T[]): ZeZrodlem<T>[] => lista.map((t) => zeZrodlem(swoja, t));
