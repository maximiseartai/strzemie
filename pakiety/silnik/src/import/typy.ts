/** Wspólne typy tego, co przychodzi z innych programów. */
import type { Uwaga } from '../wyniki.ts';

/** Zły albo cudzy plik to zwykły wynik z powodem, nie wyjątek. Wszystko, czego nie dało się przenieść, jest w `uwagi`. */
export type Wczytane<T> = { ok: true; wartosc: T; uwagi: Uwaga[] } | { ok: false; uwagi: Uwaga[] };

/**
 * Siły w jednym miejscu pręta, już w naszych znakach i jednostkach: x w m od początku pręta, N, V i T w kN, momenty w kNm.
 * Brak pola znaczy, że tamten program nic nie podał, a nie że jest tam zero. Skok siły to dwa wiersze z tym samym `x`.
 */
export interface WierszSil {
  /** Nazwa pręta i przypadku tak, jak zapisał je tamten program. */
  pret: string;
  przypadek: string;
  x: number;
  N?: number;
  V?: number;
  M?: number;
  T?: number;
  Vbok?: number;
  Mbok?: number;
}

/** Wiersz, którego czytnik nie zrozumiał: numer w pliku od 1, sam tekst i powód. */
export interface Niezrozumiany {
  linia: number;
  tekst: string;
  powod: string;
}

/** „-12,5” i „-12.5” to ta sama liczba, także z odstępem co trzy cyfry i ze znakiem minus z edytora tekstu. NaN = to nie jest liczba. */
export function naLiczbe(tekst: string): number {
  const t = tekst.trim().replace(/[\u2212\u2013]/g, '-').replace(/[\u00a0\u202f\s](?=\d{3}(?:\D|$))/g, '').replace(',', '.');
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(t) ? Number(t) : NaN;
}

/** Wielkie litery bez znaków diakrytycznych, żeby „WĘZły” i „wezly” znaczyły to samo. */
export const uprosc = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[łŁ]/g, 'L').toUpperCase();

/** Bajty pliku na tekst. Programy zapisują polskie i francuskie litery w Windows-1250 albo w UTF-8, a nowsze czasem w UTF-16. */
export function dekoduj(bajty: Uint8Array): string {
  if (bajty[0] === 0xff && bajty[1] === 0xfe) return new TextDecoder('utf-16le').decode(bajty);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bajty);
  } catch {
    return new TextDecoder('windows-1250').decode(bajty);
  }
}
