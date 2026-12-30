/**
 * Element konstrukcji, z którego układa się zadanie. Belka jest pierwsza, a rama, słup i stopa dojdą jako następne pozycje `ELEMENTY`.
 * Reszta pakietu (format, warianty, sprawdzanie) nie wie, co liczy.
 */
import type { z } from 'zod';

/** Wyniki po nazwie wielkości. */
export type Wyniki = Record<string, number>;

export interface Wielkosc {
  id: string;
  /** Z indeksem po podkreśleniu, na przykład M_Ed. */
  symbol: string;
  nazwa: string;
  jednostka: string;
  grupa: string;
  /** Wpisuje się samą wartość, bez znaku, bo kierunek wynika z nazwy. */
  bezZnaku?: true;
  /** Wynik zależy od prętów, które belka już ma, więc student musi je dostać. */
  zPretow?: true;
}

/** Dlaczego takich danych nikt nie dostaje. */
export type PowodOdrzucenia =
  /** Wartość, której element nie przyjmuje, na przykład ujemna szerokość. */
  | 'dane'
  /** Rzeczy na belce minęły się albo wypadły poza nią, więc to już inny schemat. */
  | 'uklad'
  /** Belka nie stoi. */
  | 'mechanizm'
  /** Nie da się jej zazbroić. */
  | 'zbrojenie'
  /** Wynik poza granicami, które ustawił wykładowca. */
  | 'warunek';

export interface Obliczenie {
  ok: true;
  /** Wszystkie wielkości, policzone dobrze. */
  wyniki: Readonly<Wyniki>;
  /**
   * To samo, ale to, co wynika z wcześniejszych liczb studenta, liczy się od nich. Zwykle jest jeden taki zestaw, a kilka wtedy, gdy od złej
   * liczby da się poprawnie pójść dwiema drogami.
   */
  odLiczb(przyjete: Readonly<Wyniki>): readonly Readonly<Wyniki>[];
}

export interface TypowyBlad {
  nazwa: string;
  zmiana: Record<string, string | number | boolean>;
}

export interface Element<D> {
  /** Sprawdza wzór z pliku i każdy wariant, więc obliczenia dostają tylko poprawne dane. */
  zDane: z.ZodType<D>;
  /** Wielkości, o które można zapytać przy tym wzorze. */
  wielkosci(wzor: D): Wielkosc[];
  policz(dane: D, wzor: D): Obliczenie | { ok: false; powod: PowodOdrzucenia };
  /** Te same dane z pomyłką. Pomyłki nie odrzucamy, choć belki z niej nie dałoby się zazbroić. */
  policzZBledem(dane: D): Obliczenie | null;
}
