import { useSyncExternalStore } from 'react';
import { naEkraniePowierzchnia, naEkranieStrop, naEkranieUklad, naZmianeDokumentu } from './dokument.ts';
import { slupNaEkranie, stopaNaEkranie, useUklad } from './uklad.ts';

export type Wydruk = 'notka' | 'strop' | 'rama';

function wydrukKonstrukcji(): Wydruk | null {
  const stan = useUklad.getState();
  const rama = slupNaEkranie(stan) === null && stopaNaEkranie(stan) === null && stan.uklad !== null && stan.uklad.prety.length > 0;

  return rama ? 'rama' : null;
}

export function wydruk(): Wydruk | null {
  if (naEkraniePowierzchnia()) return null;

  if (naEkranieStrop()) return 'strop';

  return naEkranieUklad() ? wydrukKonstrukcji() : 'notka';
}

export const useWydruk = (): Wydruk | null => useSyncExternalStore(naZmianeDokumentu, wydruk, wydruk);
