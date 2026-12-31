export type { Obliczenie, PowodOdrzucenia, TypowyBlad, Wielkosc, Wyniki } from './element.ts';
export { IDY_ELEMENTOW, type DaneElementu, type IdElementu } from './elementy.ts';
export {
  ileKombinacji, LIMITY, NAJWYZSZY_NUMER, sprzecznosc, wartosciParametru, WERSJA, wielkosciZadania, zadanieZDanych, zadanieZTekstu, zapiszZadanie,
  type Parametr, type Pytanie, type Wczytane, type Zadanie,
} from './format.ts';
export { BladWzoru, oblicz, type Wartosc } from './wzor.ts';
export { ileRoznych, kolejka, zlozDane, type Kolejka, type Wariant } from './warianty.ts';

export { odciskBelki } from './odcisk.ts';

export { sprawdzarka, wykrywalnosc, type Ocena } from './sprawdz.ts';
export { csvKlucza, symbolWZapisie } from './csv.ts';
export { daneZWyboru, pola, wyborZDanych, type Pole, type Wybor } from './belka/pola.ts';
export { gotoweBledy } from './belka/bledy.ts';
