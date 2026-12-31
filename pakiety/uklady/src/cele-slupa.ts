import { wymagane } from '@strzemie/silnik/wspolne';
import type { SilaPreta } from './obwiednia.ts';
import type { RamaWKombinacjach } from './rama.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';

export type SilyKonca = Readonly<Record<'N' | 'M' | 'B' | 'V' | 'Vb' | 'T', (s: Stan) => number>>;

export interface CelSlupa {
  nazwa: string;
  f: (k: SilyKonca, s: Stan) => number;
  wSrodku?: readonly [SilaPreta, 1 | -1];
}

export const RAZEM = 'Siła i moment razem';

const ZE_SKRECANIEM = 'Skręcanie z innymi siłami';

export const bezWlasnejNazwy = (nazwa: string): boolean => nazwa === RAZEM || nazwa === ZE_SKRECANIEM;

const UDZIAL_DOCISKU_WG_6_2_2 = 0.15;

const SLAD_SKRECANIA = 1e-9;

const ZNAKI = [1, -1] as const;

const NAROZA = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export interface MimosrodySlupa {
  M: number;
  B: number;
  T: number;
}

const celeScinania = (znak: 1 | -1): CelSlupa[] => {
  const jaka = znak === 1 ? 'Największa' : 'Najmniejsza';
  const [z, y] = [`${jaka} siła poprzeczna wzdłuż osi z`, `${jaka} siła poprzeczna wzdłuż osi y`];

  return [
    { nazwa: z, f: ({ V }, s) => znak * V(s), wSrodku: ['V', znak] }, { nazwa: z, f: ({ V, N }, s) => znak * V(s) + UDZIAL_DOCISKU_WG_6_2_2 * N(s) },
    { nazwa: y, f: ({ Vb }, s) => znak * Vb(s), wSrodku: ['Vbok', znak] }, { nazwa: y, f: ({ Vb, N }, s) => znak * Vb(s) + UDZIAL_DOCISKU_WG_6_2_2 * N(s) },
  ];
};

const celeSkrecania = (znak: 1 | -1, e: MimosrodySlupa): CelSlupa[] => [
  { nazwa: znak === 1 ? 'Największe skręcanie' : 'Najmniejsze skręcanie', f: ({ T }, s) => znak * T(s), wSrodku: ['T', znak] },
  ...NAROZA.flatMap(([y, z]): CelSlupa[] => [
    { nazwa: ZE_SKRECANIEM, f: ({ T, V, Vb }, s) => (znak * T(s)) / e.T + y * V(s) + z * Vb(s) },
    { nazwa: ZE_SKRECANIEM, f: ({ T, N, M, B }, s) => (znak * T(s)) / e.T + N(s) + (y * M(s)) / e.M + (z * B(s)) / e.B },
  ]),
];

function skrecane({ rama: { stany, przedzialy }, wersje }: Pick<RamaWKombinacjach, 'rama' | 'wersje'>, prety: readonly number[]): boolean {
  const zakresy = prety.map((nr) => [nr, nr + 1].map((i) => wymagane(przedzialy[i], `przedziały pręta ${nr}`) * NA_PRZEDZIAL));
  const [od, dokad] = [WIELKOSCI.indexOf('T') * WSPOLCZYNNIKI, (WIELKOSCI.indexOf('T') + 1) * WSPOLCZYNNIKI];

  return [...stany, ...wersje.flatMap(({ dodatek }) => dodatek ?? [])].some(({ W }) => zakresy.some(([poczatek, koniec]) => W.subarray(poczatek, koniec).some((v, i) => i % NA_PRZEDZIAL >= od && i % NA_PRZEDZIAL < dokad && Math.abs(v) > SLAD_SKRECANIA)));
}

export const celeScinaniaISkrecania = (r: Pick<RamaWKombinacjach, 'rama' | 'wersje'>, prety: readonly number[], e: MimosrodySlupa): CelSlupa[] =>
  [...ZNAKI.flatMap(celeScinania), ...(skrecane(r, prety) ? ZNAKI.flatMap((znak) => celeSkrecania(znak, e)) : [])];
