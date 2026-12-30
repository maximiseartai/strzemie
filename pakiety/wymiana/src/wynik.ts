/** Wynik wczytania albo zapisu cudzego pliku. Czego nie umiemy przenieść, stoi w `uwagi`. Nic nie znika po cichu. */
import type { Uwaga } from '@strzemie/silnik';

export type Wczytane<T> = { ok: true; wartosc: T; uwagi: Uwaga[] } | { ok: false; uwagi: Uwaga[] };

export interface Uwagi {
  /** @param kto pręt, węzeł albo obciążenie, którego to dotyczy. Ta sama uwaga o stu prętach jest jedną uwagą z listą. */
  dodaj(poziom: Uwaga['poziom'], tresc: string, kto?: string): void;
  saBledy(): boolean;
  /** Od najpoważniejszych. */
  lista(): Uwaga[];
}

const NAJWIECEJ_NAZW = 5;
const KOLEJNOSC: Uwaga['poziom'][] = ['blad', 'ostrzezenie', 'informacja'];

export function zbierajUwagi(): Uwagi {
  const wszystkie = new Map<string, { poziom: Uwaga['poziom']; tresc: string; kto: Set<string> }>();
  return {
    dodaj(poziom, tresc, kto) {
      const klucz = `${poziom}\n${tresc}`;
      let u = wszystkie.get(klucz);
      if (!u) wszystkie.set(klucz, (u = { poziom, tresc, kto: new Set() }));
      if (kto !== undefined) u.kto.add(kto);
    },
    saBledy: () => [...wszystkie.values()].some((u) => u.poziom === 'blad'),
    lista: () => [...wszystkie.values()].sort((a, b) => KOLEJNOSC.indexOf(a.poziom) - KOLEJNOSC.indexOf(b.poziom)).map(({ poziom, tresc, kto }) => {
      const reszta = kto.size - NAJWIECEJ_NAZW;
      return { poziom, pole: '', tresc: kto.size === 0 ? tresc : `${tresc} Dotyczy: ${[...kto].slice(0, NAJWIECEJ_NAZW).join(', ')}${reszta > 0 ? ` i ${reszta} innych` : ''}.` };
    }),
  };
}

/** Zły albo cudzy plik to zwykły wynik z powodem, a nie wyjątek. */
export const nieudane = (tresc: string): { ok: false; uwagi: Uwaga[] } => ({ ok: false, uwagi: [{ poziom: 'blad', pole: '', tresc }] });
