/** Odczyt i zmiana jednego pola projektu wskazanego ścieżką, na przykład `obciazenia.1.q1`. Elementy list liczą się od zera. */
import { wartoscPola, type Wartosc, type Wartosci } from './wzor.ts';

type Slownik = Record<string, unknown>;

/** Te nazwy należą do JavaScriptu, a nie do danych. */
const ZASTRZEZONE = new Set(['__proto__', 'constructor', 'prototype']);

const krokiSciezki = (sciezka: string): string[] => sciezka.split('.');
export const bezpieczna = (sciezka: string): boolean => krokiSciezki(sciezka).every((k) => /^[A-Za-z0-9_]{1,40}$/.test(k) && !ZASTRZEZONE.has(k));

const wewnatrz = (o: unknown, klucz: string): unknown => (typeof o === 'object' && o !== null && Object.hasOwn(o, klucz) ? (o as Slownik)[klucz] : undefined);

export const odczytaj = (dane: unknown, sciezka: string): unknown => krokiSciezki(sciezka).reduce(wewnatrz, dane);

/** Kopia danych z podmienionymi polami. null = jakieś pole leży w miejscu, którego dane nie mają. */
export function wstaw(dane: unknown, zmiany: Readonly<Record<string, Wartosc>>, parametry: Wartosci): unknown {
  const wynik = structuredClone(dane);
  for (const [sciezka, zapis] of Object.entries(zmiany)) {
    const kroki = krokiSciezki(sciezka);
    const cel = kroki.slice(0, -1).reduce(wewnatrz, wynik);
    if (!bezpieczna(sciezka) || typeof cel !== 'object' || cel === null) return null;
    if (Array.isArray(cel) && !Object.hasOwn(cel, kroki.at(-1)!)) return null;
    (cel as Slownik)[kroki.at(-1)!] = wartoscPola(zapis, parametry);
  }
  return wynik;
}
