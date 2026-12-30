/** Wyniki porównań. Plik zapisuje `weryfikacja/ekran/zbierz.ts`, więc żadnej liczby na tej stronie nikt nie wpisuje ręcznie. */
import surowe from './dane.json';
import type { DaneSprawdzenia } from './typy.ts';

export const DANE = surowe as unknown as DaneSprawdzenia;
