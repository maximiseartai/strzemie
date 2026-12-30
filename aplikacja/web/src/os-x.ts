/**
 * Jedna skala pozioma dla schematu, wykresów i paska pod bryłą.
 * Szerokość mierzy układ strony i podaje ją przez `OsXKontekst`. Nikt inny nie liczy położenia w pikselach.
 */
import { createContext, useContext } from 'react';

export interface OsX {
  /** Długość belki, m. */
  L: number;
  /** Szerokość całego obszaru rysunku, px. */
  szerokosc: number;
  /** Miejsce na podpisy osi pionowej po lewej. */
  lewy: number;
  prawy: number;
  doPx: (x: number) => number;
  /** Położenie na belce dla piksela liczonego od lewej krawędzi obszaru, przycięte do belki. */
  doX: (px: number) => number;
}

export function utworzOsX(L: number, szerokosc: number): OsX {
  const waski = szerokosc < 560;
  const lewy = waski ? 40 : 56;
  const prawy = waski ? 8 : 16;
  const dlugosc = Math.max(szerokosc - lewy - prawy, 1);
  return {
    L,
    szerokosc,
    lewy,
    prawy,
    doPx: (x) => lewy + (x / L) * dlugosc,
    doX: (px) => Math.min(Math.max(((px - lewy) / dlugosc) * L, 0), L),
  };
}

export const OsXKontekst = createContext<OsX | null>(null);

export function useOsX(): OsX {
  const os = useContext(OsXKontekst);
  if (!os) throw new Error('useOsX działa tylko wewnątrz układu strony Belka.');
  return os;
}
