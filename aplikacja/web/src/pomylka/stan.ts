import { create } from 'zustand';
import type { IdPomylki } from '@strzemie/silnik';
import type { MozliwaPomylka, PoliczonaPomylka } from './licz.ts';

export type Odpowiedz = 'ostrzeze' | 'nagle';

interface StanPomylki {
  wybrana: IdPomylki | null;
  odpowiedzi: ReadonlyMap<MozliwaPomylka, Odpowiedz>;
  bezPytan: boolean;
}

export const usePomylka = create<StanPomylki>(() => ({ wybrana: null, odpowiedzi: new Map(), bezPytan: false }));

export const wybierzPomylke = (wybrana: IdPomylki): void => usePomylka.setState({ wybrana });

export const odpowiedz = (pomylka: MozliwaPomylka, co: Odpowiedz): void => usePomylka.setState((s) => ({ odpowiedzi: new Map([...s.odpowiedzi, [pomylka, co]]) }));

export const pominPytania = (): void => usePomylka.setState({ bezPytan: true });

export const czekaNaOdpowiedz = ({ odpowiedzi, bezPytan }: StanPomylki, pomylka: MozliwaPomylka | null): boolean => pomylka !== null && !bezPytan && !odpowiedzi.has(pomylka);

export function czynnaPomylka(lista: readonly PoliczonaPomylka[], wybrana: IdPomylki | null): MozliwaPomylka | null {
  const mozliwe = lista.filter((p) => p.ok);

  return mozliwe.find((p) => p.id === wybrana) ?? mozliwe[0] ?? null;
}

export function wspolnyPowod(lista: readonly PoliczonaPomylka[]): string | null {
  const [pierwsza] = lista;

  return pierwsza && !pierwsza.ok && lista.every((p) => !p.ok && p.powod === pierwsza.powod) ? pierwsza.powod : null;
}
