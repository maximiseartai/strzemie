import { create } from 'zustand';
import type { IdPomylki } from '@strzemie/silnik';
import type { MozliwaPomylka, PoliczonaPomylka } from './licz.ts';

interface StanPomylki {
  wybrana: IdPomylki | null;
}

export const usePomylka = create<StanPomylki>(() => ({ wybrana: null }));

export const wybierzPomylke = (wybrana: IdPomylki): void => usePomylka.setState({ wybrana });

export function czynnaPomylka(lista: readonly PoliczonaPomylka[], wybrana: IdPomylki | null): MozliwaPomylka | null {
  const mozliwe = lista.filter((p) => p.ok);

  return mozliwe.find((p) => p.id === wybrana) ?? mozliwe[0] ?? null;
}

export function wspolnyPowod(lista: readonly PoliczonaPomylka[]): string | null {
  const [pierwsza] = lista;

  return pierwsza && !pierwsza.ok && lista.every((p) => !p.ok && p.powod === pierwsza.powod) ? pierwsza.powod : null;
}
