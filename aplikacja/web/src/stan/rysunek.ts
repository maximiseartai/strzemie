import { useSyncExternalStore } from 'react';
import { naEkranieStrop, naEkranieUklad, naZmianeDokumentu } from './dokument.ts';
import { usePowierzchnia } from './powierzchnia.ts';
import { slupNaEkranie, stopaNaEkranie, useUklad } from './uklad.ts';

export type DoNarysowania = { readonly rodzaj: 'slup'; readonly pret: string } | { readonly rodzaj: 'stopa' | 'pasmo' | 'plyta' };

export function rysunekNaEkranie(): DoNarysowania | null {
  const { powierzchnia } = usePowierzchnia.getState();

  if (powierzchnia) return powierzchnia.praca === 'plyta' && powierzchnia.obrys.length > 0 ? { rodzaj: 'plyta' } : null;
  const stan = useUklad.getState();
  const slup = slupNaEkranie(stan);

  if (slup !== null) return { rodzaj: 'slup', pret: slup };

  if (stopaNaEkranie(stan) !== null) return { rodzaj: 'stopa' };

  return stan.pret?.czym === 'pasmo' ? { rodzaj: 'pasmo' } : null;
}

const jestRysunek = (): boolean => rysunekNaEkranie() !== null;

export const useJestRysunek = (): boolean => useSyncExternalStore(naZmianeDokumentu, jestRysunek, jestRysunek);

function jestKomplet(): boolean {
  if (naEkranieStrop()) return true;
  const { uklad, stal } = useUklad.getState();

  return naEkranieUklad() && rysunekNaEkranie() === null && stal === null && (uklad?.elementy ?? []).some((e) => e.rodzaj !== 'belkaStalowa');
}

export const useJestKomplet = (): boolean => useSyncExternalStore(naZmianeDokumentu, jestKomplet, jestKomplet);
