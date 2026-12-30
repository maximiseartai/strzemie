/**
 * Wczytywanie każdego dokumentu, który program zapisuje. Teczka mieści w sobie belki, a z czasem słup i stopę zapisane jako układ,
 * więc jej pakiet stoi nad pozostałymi i jako jedyny zna je wszystkie.
 */
import { wczytajDokument as wczytajBelkeAlboUklad, type Dokument as BelkaAlboUklad } from '@strzemie/uklady';
import { zTeczka, type Teczka } from './schemat.ts';

export type Dokument = BelkaAlboUklad | { rodzaj: 'teczka'; teczka: Teczka };
export const WERSJA_TECZKI = 1;

/** Rzuca `ZodError`, gdy dokument jest zepsuty, i zwykły błąd, gdy pochodzi z nowszego programu. */
export function wczytajDokument(json: unknown): Dokument {
  if (typeof json !== 'object' || json === null || !('rodzaj' in json) || json.rodzaj !== 'teczka') return wczytajBelkeAlboUklad(json);
  if ('wersja' in json && typeof json.wersja === 'number' && json.wersja > WERSJA_TECZKI) throw new Error(`Strop zapisano w nowszej wersji programu (${json.wersja}). Zaktualizuj Strzemię.`);
  return { rodzaj: 'teczka', teczka: zTeczka.parse(json) };
}
