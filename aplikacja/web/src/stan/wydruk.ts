import { useSyncExternalStore } from 'react';
import { naEkraniePowierzchnia, naEkranieStrop, naEkranieUklad, naZmianeDokumentu } from './dokument.ts';
import { usePowierzchnia } from './powierzchnia.ts';
import { useUklad } from './uklad.ts';

export type Wydruk = 'notka' | 'strop' | 'rama' | 'powierzchnia';

export function wydruk(): Wydruk | null {
  if (naEkraniePowierzchnia()) return usePowierzchnia.getState().powierzchnia!.obrys.length > 0 ? 'powierzchnia' : null;

  if (naEkranieStrop()) return 'strop';

  if (!naEkranieUklad()) return 'notka';

  return (useUklad.getState().uklad?.prety.length ?? 0) > 0 ? 'rama' : null;
}

export const useWydruk = (): Wydruk | null => useSyncExternalStore(naZmianeDokumentu, wydruk, wydruk);
