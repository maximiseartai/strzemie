/**
 * Losowanie belek: punkt ciągu Sobola, wartości handlowe, filtr wykonalności, wynik silnika.
 * Zakresy i filtr pochodzą z research/07, punkt 4.1. O tym, czy belkę da się wykonać, decydują sprawdzenia silnika, nie osobne wzory.
 */
import type { KlasaBetonu } from '@strzemie/silnik';
import { modelBelki, policzBelke, warunkiKonstrukcyjne, zginanieBelki, type PoliczonaBelka } from './belka.ts';
import type { DaneBelki, IdZakresu, IdZbioru, PowodOdrzucenia } from './rekord.ts';
import { ciagSobola, losowe32 } from './sobol.ts';

const co = (od: number, do_: number, krok: number): number[] => Array.from({ length: Math.round((do_ - od) / krok) + 1 }, (_, i) => od + i * krok);

const PODSTAWOWY = {
  b_mm: co(200, 400, 50),
  h_mm: co(300, 800, 50),
  beton: ['C20/25', 'C25/30', 'C30/37', 'C35/45', 'C40/50', 'C45/55', 'C50/60'] satisfies KlasaBetonu[],
  c_nom_mm: [25, 30, 35, 40],
  n_dol_szt: co(2, 6, 1),
  fi_dol_mm: [12, 14, 16, 20, 25, 28, 32],
  n_gora_szt: co(2, 4, 1),
  fi_gora_mm: [10, 12, 14, 16, 20],
  fi_strz_mm: [6, 8, 10, 12],
  n_ciec_strz: [2, 4],
  s_strz_mm: co(75, 300, 25),
};
export type Zakres = typeof PODSTAWOWY;

export const ZAKRESY: Record<IdZakresu, Zakres> = {
  podstawowy: PODSTAWOWY,
  poza_zakresem: { ...PODSTAWOWY, b_mm: [450, 500, 600], h_mm: co(850, 1200, 50) },
  /** Te same belki co w podstawowym, ale zostają tylko te, w których beton miażdży się, zanim stal popłynie. */
  trudny: PODSTAWOWY,
};

/** Wielkości, które nie mają wartości handlowych. */
export const SMUKLOSC = [8, 22] as const;
export const UDZIAL_M_QP = [0.35, 0.7] as const;
const KROK_ROZPIETOSCI = 50;
const PROPORCJE = [1, 3] as const;

const WARUNKI_WYKONANIA = ['odstepPretow', 'zbrojenieMinimalne', 'zbrojenieMaksymalne', 'rozstawStrzemion', 'stopienStrzemion'] as const satisfies readonly PowodOdrzucenia[];

const wybierz = <T>(lista: readonly T[], u: number): T => lista[Math.floor(u * lista.length)]!;
const pomiedzy = ([od, do_]: readonly [number, number], u: number): number => od + (do_ - od) * u;

/** Sam przekrój, bez rozpiętości i obciążenia. Dwie belki o tym samym kluczu mają te same nośności. */
export const kluczPrzekroju = (d: DaneBelki): string =>
  [d.b_mm, d.h_mm, d.beton, d.c_nom_mm, d.n_dol_szt, d.fi_dol_mm, d.n_gora_szt, d.fi_gora_mm, d.fi_strz_mm, d.n_ciec_strz, d.s_strz_mm].join('/');

export type Kandydat = { przyjety: true; rekord: PoliczonaBelka } | { przyjety: false; powod: PowodOdrzucenia };

/** Jedna belka z jednego punktu ciągu. */
export function kandydat(idZakresu: IdZakresu, u: readonly number[], pomin: ReadonlySet<string>): Kandydat {
  const z = ZAKRESY[idZakresu];
  const odrzuc = (powod: PowodOdrzucenia): Kandydat => ({ przyjety: false, powod });
  const [b_mm, h_mm] = [wybierz(z.b_mm, u[0]!), wybierz(z.h_mm, u[1]!)];
  if (h_mm / b_mm < PROPORCJE[0] || h_mm / b_mm > PROPORCJE[1]) return odrzuc('proporcje');

  const przekroj = {
    b_mm, h_mm, beton: wybierz(z.beton, u[2]!), c_nom_mm: wybierz(z.c_nom_mm, u[3]!),
    n_dol_szt: wybierz(z.n_dol_szt, u[4]!), fi_dol_mm: wybierz(z.fi_dol_mm, u[5]!),
    n_gora_szt: wybierz(z.n_gora_szt, u[6]!), fi_gora_mm: wybierz(z.fi_gora_mm, u[7]!),
    fi_strz_mm: wybierz(z.fi_strz_mm, u[8]!), n_ciec_strz: wybierz(z.n_ciec_strz, u[9]!), s_strz_mm: wybierz(z.s_strz_mm, u[10]!),
  };
  // Nośność na zginanie nie zależy od rozpiętości ani obciążenia, więc na razie wpisujemy jakiekolwiek.
  const model = modelBelki({ ...przekroj, l_eff_mm: 6000, m_qp_knm: 1 });
  const { MRd, d, postac } = zginanieBelki(model);
  if (idZakresu === 'trudny' && postac === 'stalPlynie') return odrzuc('stalPlynie');
  const warunki = warunkiKonstrukcyjne(model);
  const niewykonalna = WARUNKI_WYKONANIA.find((id) => warunki.find((s) => s.id === id)!.status === 'przekroczone');
  if (niewykonalna) return odrzuc(niewykonalna);

  const kroki = [Math.ceil((SMUKLOSC[0] * d) / KROK_ROZPIETOSCI), Math.floor((SMUKLOSC[1] * d) / KROK_ROZPIETOSCI)] as const;
  const dane: DaneBelki = {
    ...przekroj,
    l_eff_mm: Math.floor(pomiedzy([kroki[0], kroki[1] + 1], u[11]!)) * KROK_ROZPIETOSCI,
    m_qp_knm: Math.round(pomiedzy(UDZIAL_M_QP, u[12]!) * MRd * 10) / 10,
  };
  if (pomin.has(kluczPrzekroju(dane))) return odrzuc('powtorzona');
  return { przyjety: true, rekord: policzBelke(dane) };
}

/** Kawałek ciągu, który dostaje jeden wątek. */
export interface Porcja {
  zakres: IdZakresu;
  ziarno: number;
  od: number;
  ile: number;
  /** Klucze przekrojów, których nie wolno powtórzyć. */
  pomin: ReadonlySet<string>;
}

export type WynikKandydata = PoliczonaBelka | PowodOdrzucenia;

export function policzPorcje({ zakres, ziarno, od, ile, pomin }: Porcja): WynikKandydata[] {
  const punkt = ciagSobola(ziarno);
  return Array.from({ length: ile }, (_, i) => {
    const k = kandydat(zakres, punkt(od + i), pomin);
    return k.przyjety ? k.rekord : k.powod;
  });
}

/** Zestaw składa się z części, każda z własnym zakresem i własnym ciągiem. */
export interface Czesc {
  zakres: IdZakresu;
  liczba: number;
}

export const PRZEDROSTKI: Record<IdZbioru, string> = {
  pokazowy: 'P', sprawdzajacy: 'S', kalibracyjny: 'K', testowy: 'T', poza_zakresem: 'Z', trudny: 'N', wlasny: 'W',
};

/** Każda część ma własny ciąg, także gdy ziarno zestawu jest to samo. */
export const ziarnoCzesci = (ziarno: number, zbior: IdZbioru, nr: number): number => {
  let z = losowe32(ziarno)();
  for (const znak of `${zbior}/${nr}`) z = losowe32((z ^ znak.charCodeAt(0)) >>> 0)();
  return z;
};

/**
 * Kolejność rekordów z kilku części. Każdy kolejny kawałek zestawu ma ten sam udział każdej części,
 * więc pierwszych 60 belek zbioru pokazowego też zawiera 10% belek, w których stal nie płynie.
 */
export function przeplec<T>(czesci: readonly (readonly T[])[], ziarno: number): T[] {
  const losuj = losowe32(ziarno);
  return czesci
    .flatMap((lista) => lista.map((element, i) => ({ element, klucz: (i + losuj() / 2 ** 32) / lista.length })))
    .sort((a, b) => a.klucz - b.klucz)
    .map(({ element }) => element);
}
