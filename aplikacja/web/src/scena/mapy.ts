/** Skale kolorów. Każda jest przywiązana do materiału lub granicy, więc kolor znaczy to samo po zmianie obciążenia. */
import type { Model } from '@strzemie/silnik';
import type { Wielkosc } from '../format.ts';
import type { IdMapy } from '../stan/widok.ts';

/** Wytrzymałości, do których odnosimy naprężenia, MPa. Wszystkie dodatnie. */
export interface Wytrzymalosci {
  fc: number;
  fct: number;
  fy: number;
  fyw: number;
}

export function wytrzymalosciObliczeniowe({ projekt: { parametry }, beton, stal, stalStrzemion }: Model): Wytrzymalosci {
  return {
    fc: (parametry.alfaCC * beton.fck) / parametry.gammaC,
    fct: beton.fctm,
    fy: stal.fyk / parametry.gammaS,
    fyw: stalStrzemion.fyk / parametry.gammaS,
  };
}

export interface Skala {
  tytul: string;
  wielkosc: Wielkosc;
  /** Wartość na dole paska. Ujemna = skala dwubiegunowa z zerem w połowie. */
  dol: number;
  gora: number;
  /** Zmienne CSS od dołu do góry paska. */
  kolory: readonly [string, string, string];
  /** Znaczenie końców paska. null, gdy mówią je same liczby. */
  slowoGora: string | null;
  slowoDol: string | null;
  /** Co znaczy czerwony koniec paska. */
  ponad: string;
}

const NAPREZENIA = ['--sciskanie', '--mapa-zero', '--rozciaganie'] as const;

export const skalaBetonu = (w: Wytrzymalosci): Skala => ({
  tytul: 'Beton', wielkosc: 'sigmaBetonu', dol: -w.fc, gora: w.fct, kolory: NAPREZENIA,
  slowoGora: 'rozciąganie', slowoDol: 'ściskanie', ponad: 'ponad wytrzymałość',
});

export const skalaStali = (w: Wytrzymalosci): Skala => ({
  tytul: 'Stal', wielkosc: 'sigmaStali', dol: -w.fy, gora: w.fy, kolory: NAPREZENIA,
  slowoGora: 'rozciąganie', slowoDol: 'ściskanie', ponad: 'stal płynie',
});

/** Skala wielkości jednakowej dla całego przekroju. null = mapa jej nie ma. */
export function skalaPrzekroju(mapa: IdMapy, { projekt }: Model): Skala | null {
  switch (mapa) {
    case 'wytezenie':
      return {
        tytul: 'Wytężenie', wielkosc: 'procent', dol: 0, gora: 100,
        kolory: ['--mapa-wytezenie-1', '--mapa-wytezenie-2', '--mapa-wytezenie-3'],
        slowoGora: null, slowoDol: null, ponad: 'przekroczone',
      };
    case 'ugiecie':
      return {
        tytul: 'Ugięcie', wielkosc: 'ugiecie', dol: 0,
        gora: (projekt.belka.dlugosc * 1000) / projekt.parametry.ugiecieGraniczne,
        kolory: ['--mapa-ugiecie-1', '--mapa-ugiecie-2', '--mapa-ugiecie-3'],
        slowoGora: null, slowoDol: null, ponad: 'przekroczone',
      };
    case 'rysy':
      return {
        tytul: 'Rysy', wielkosc: 'rysa', dol: 0, gora: projekt.parametry.wMax,
        kolory: ['--mapa-rysy-1', '--mapa-rysy-2', '--mapa-rysy-3'],
        slowoGora: null, slowoDol: null, ponad: 'przekroczone',
      };
    case 'brak':
    case 'betonNaprezenia':
    case 'stalNaprezenia':
      return null;
    default:
      return mapa satisfies never;
  }
}

/** Miejsce wartości na pasku, 0 = dół, 1 = góra. Poza paskiem wynik wychodzi poza ten zakres. */
export const naPasku = ({ dol, gora }: Skala, wartosc: number): number =>
  dol < 0 ? 0.5 + (0.5 * wartosc) / (wartosc >= 0 ? gora : -dol) : (wartosc - dol) / (gora - dol);

/** Wartość dla miejsca na pasku. Odwrotność `naPasku`. */
export const zPaska = ({ dol, gora }: Skala, u: number): number =>
  dol < 0 ? (u >= 0.5 ? (2 * u - 1) * gora : (1 - 2 * u) * dol) : dol + u * (gora - dol);

const MNOZNIKI = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

/** Największe ugięcie na ekranie, m. Od niego zależy też wysokość podpór. */
export const najwiekszeUgiecieNaEkranie = ({ projekt, geometria }: Model): number =>
  Math.min(0.05 * projekt.belka.dlugosc, (0.8 * geometria.h) / 1000);

/**
 * Mnożnik ugięcia z szeregu 1, 2, 5. Poprzedni zostaje, dopóki belka mieści się w kadrze i nadal widać, że się ugina,
 * bo inaczej przy przeciąganiu siły kształt przeskakiwałby zamiast rosnąć.
 * Belka przeciążona potrafi ugiąć się o metry, więc mnożnik może być też mniejszy od 1.
 */
export function dobierzSkaleUgiecia(model: Model, ugiecieMax: number, poprzednia: number | null): number {
  const limit = najwiekszeUgiecieNaEkranie(model) * 1000;
  if (!(ugiecieMax > 0) || !Number.isFinite(ugiecieMax)) return poprzednia ?? 1;
  if (poprzednia !== null && poprzednia * ugiecieMax <= limit && poprzednia * ugiecieMax >= 0.15 * limit) return poprzednia;
  return MNOZNIKI.findLast((m) => m * ugiecieMax <= limit) ?? MNOZNIKI[0]!;
}

/** Czym obraz różni się od prawdziwej belki. */
export const opisSkali = (skala: number): string => `${
  skala > 1 ? `Ugięcie powiększone ${skala} razy.`
    : skala < 1 ? `Ugięcie pomniejszone ${Math.round(1 / skala)} razy, żeby belka zmieściła się na ekranie.` : 'Ugięcie w prawdziwej skali.'
} Położenie rys jest schematyczne.`;
