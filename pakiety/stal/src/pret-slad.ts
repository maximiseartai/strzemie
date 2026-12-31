import { Liczba, plKrotko, wpisz, wpiszKrotko, zeZrodlem, type Czlon, type Dane, type IdNormy, type Krok, type KrokRachunku, type ZrodloLiczby } from '@strzemie/silnik/wspolne';
import type { PretStalowy, PrzekrojPreta, WynikPreta } from './pret.ts';
import type { NazwaSily } from './sily-preta.ts';

export interface OpisywanyPret {
  pret: PretStalowy;
  dane: Dane<PretStalowy>;
  wynik: WynikPreta;
}

export interface Slad {
  readonly kroki: Krok[];
  readonly krok: (k: KrokRachunku) => Liczba;
}

export function nowySlad(): Slad {
  const kroki: Krok[] = [];

  return {
    kroki,
    krok: (k) => {
      const zNorma = zeZrodlem('EC3-1-1:2006', k);
      kroki.push(zNorma);

      return Liczba.zKroku(zNorma);
    },
  };
}

const CYFR_ZNACZACYCH = 4;

const NAJWIECEJ_MIEJSC = 9;

export function znaczaco(liczba: Liczba, najmniejMiejsc: number): Czlon {
  const rzad = liczba.wartosc === 0 ? 0 : Math.floor(Math.log10(Math.abs(liczba.wartosc)));

  return wpisz(liczba, Math.min(NAJWIECEJ_MIEJSC, Math.max(najmniejMiejsc, CYFR_ZNACZACYCH - 1 - rzad)));
}

const MIEJSC_W_NORMIE = 4;

const wspolczynnikZ = (norma: IdNormy) => (wartosc: number, punkt: string): Czlon => wpiszKrotko(Liczba.zNormy(wartosc, { norma, punkt }), MIEJSC_W_NORMIE);

export const zEC3 = wspolczynnikZ('EC3-1-1:2006');

export const zSrodnikow = wspolczynnikZ('EC3-1-5:2008');

export const zBelekSuwnicowych = wspolczynnikZ('EC3-6:2009');

export const gammaM0 = (): Czlon => zEC3(1, 'NA.14');

export const gammaM1 = (): Czlon => zEC3(1, 'NA.14');

export const modulE = (): Czlon => zEC3(210_000, '3.2.6(1)');

export function zSilZestawu({ dane }: OpisywanyPret, nr: number, sily: readonly NazwaSily[]): readonly ZrodloLiczby[] {
  const przedzialy = dane.zestawy[nr]?.przedzialy ?? [];

  return [dane.dlugoscM, ...przedzialy.flatMap((p) => sily.flatMap((co) => p.sily[co]))];
}

export function gdzie({ pret }: OpisywanyPret, { zestaw, xM }: Pick<PrzekrojPreta, 'zestaw' | 'xM'>): string {
  return `${pret.zestawy[zestaw]?.nazwa ?? ''}. Miejsce: ${plKrotko(xM)} m od początku.`;
}
