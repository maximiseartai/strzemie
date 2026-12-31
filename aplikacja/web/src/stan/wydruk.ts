import { useSyncExternalStore } from 'react';
import { naEkranieStrop, naEkranieUklad, naZmianeDokumentu } from './dokument.ts';
import { usePowierzchnia } from './powierzchnia.ts';
import { useUklad } from './uklad.ts';

export type Wydruk = 'notka' | 'strop' | 'rama' | 'powierzchnia';

export function wydruk(): Wydruk | null {
  const { powierzchnia } = usePowierzchnia.getState();

  if (powierzchnia) return powierzchnia.obrys.length > 0 ? 'powierzchnia' : null;

  if (naEkranieStrop()) return 'strop';

  if (!naEkranieUklad()) return 'notka';

  return (useUklad.getState().uklad?.prety.length ?? 0) > 0 ? 'rama' : null;
}

export const useWydruk = (): Wydruk | null => useSyncExternalStore(naZmianeDokumentu, wydruk, wydruk);
