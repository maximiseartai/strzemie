/** Cudze liczby i to, który powód jest włączony. Znika po otwarciu innej belki, a zostaje po przejściu do belki i z powrotem. */
import { create } from 'zustand';
import type { IdPowodu, PytanieOWynik, WielkoscWyniku } from '@strzemie/silnik';
import { useProjekt } from '../stan/projekt.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export const WIELKOSCI = ['M', 'V', 'R', 'As', 'MRd', 'ugiecie', 'rysa'] as const satisfies readonly WielkoscWyniku[];

const MIEJSCA = ['przeslo', 'podpora'] as const;

export type KluczPytania = `${WielkoscWyniku}/${'przeslo' | 'podpora'}/${number}`;
export const klucz = ({ wielkosc, miejsce }: PytanieOWynik): KluczPytania => `${wielkosc}/${miejsce.rodzaj}/${miejsce.nr}`;
export function pytanieZ(k: KluczPytania): PytanieOWynik {
  const [wielkosc, rodzaj, nr] = k.split('/');

  return {
    wielkosc: wymagane(WIELKOSCI.find((w) => w === wielkosc), `wielkość ${k}`),
    miejsce: { rodzaj: wymagane(MIEJSCA.find((m) => m === rodzaj), `miejsce ${k}`), nr: Number(nr) },
  };
}

export interface StanRoznicy {
  /** Tekst z pola, tak jak go wpisano: z liczby cyfr wynika, jak dokładny jest cudzy wynik. */
  wpisy: Partial<Record<KluczPytania, string>>;
  /** Wiersze dodane do tych, które stoją od początku. */
  dodane: KluczPytania[];
  /** Tabela ze schowka. Gdy jest, liczby bierze się z niej, a nie z pól. */
  tabela: { tekst: string; odwrocM: boolean | null; przypadek: string | null } | null;
  /**
   * Co przesuwa linię Strzemienia. `klucz` to `kluczPowodu` albo `lista:` i nazwa z listy wszystkich, a `powody` mówi, które z powodów działających
   * razem są włączone. null = widać samo Strzemię.
   */
  wlaczony: { klucz: string; powody: readonly IdPowodu[] } | null;
}

export const POCZATEK: StanRoznicy = { wpisy: {}, dodane: [], tabela: null, wlaczony: null };
export const useRoznica = create<StanRoznicy>(() => POCZATEK);

useProjekt.subscribe((teraz, przed) => {
  if (teraz.sesja !== przed.sesja) useRoznica.setState(POCZATEK);
});
