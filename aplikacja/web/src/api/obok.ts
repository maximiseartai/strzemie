import type { Uklad } from '@strzemie/uklady';
import { create } from 'zustand';
import { useDokument } from '../stan/dokument.ts';
import { rozpoznajTenDokument } from './praca.ts';
import { nowaKonstrukcjaZPowrotem, wrocPoZapisie } from './zapis.ts';

export interface PowrotDoDokumentu {
  readonly nazwa: string;
  readonly wroc: () => Promise<void>;
  readonly prowadziStad: () => boolean;
}

const NAJWIECEJ_POWROTOW = 8;

const usePowroty = create<{ readonly powroty: readonly PowrotDoDokumentu[] }>(() => ({ powroty: [] }));

export async function otworzObok(uklad: Uklad, nazwaPowrotu: string): Promise<boolean> {
  const wroc = await nowaKonstrukcjaZPowrotem(uklad);

  if (!wroc) return false;
  const powrot = { nazwa: nazwaPowrotu, wroc: () => wrocPoZapisie(wroc), prowadziStad: rozpoznajTenDokument() } satisfies PowrotDoDokumentu;
  usePowroty.setState(({ powroty }) => ({ powroty: [...powroty, powrot].slice(-NAJWIECEJ_POWROTOW) }));

  return true;
}

const stad = (powroty: readonly PowrotDoDokumentu[]): PowrotDoDokumentu | null => powroty.findLast((p) => p.prowadziStad()) ?? null;

export const powrotStad = (): PowrotDoDokumentu | null => stad(usePowroty.getState().powroty);

export function usePowrotStad(): PowrotDoDokumentu | null {
  const powroty = usePowroty((s) => s.powroty);

  return useDokument(() => stad(powroty));
}
