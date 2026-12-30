/** Zapis liczb, których jednostka przychodzi z silnika jako tekst. */
import { liczba, zapis, type Wielkosc } from '../format.ts';

const WIELKOSC_JEDNOSTKI: Record<string, Wielkosc> = {
  kNm: 'moment', kN: 'sila', 'kN/m': 'liniowe', MPa: 'sigmaBetonu', '‰': 'promile', '%': 'procent', 'cm²': 'pole', m: 'polozenie',
};

/** W milimetrach podajemy i rysy, i ugięcia, i rozstawy. Rozróżnia je rząd wielkości granicy. */
const wielkoscMilimetrow = (granica: number): Wielkosc => (granica < 2 ? 'rysa' : granica < 100 ? 'ugiecie' : 'wymiar');

/** Tyle miejsc po przecinku, żeby liczba rzędu `skala` miała podaną liczbę cyfr znaczących. */
function zapisz(wartosc: number, skala: number, cyfry: number): string {
  const rzad = skala === 0 || !Number.isFinite(skala) ? 0 : Math.floor(Math.log10(Math.abs(skala)));
  return zapis(wartosc, Math.min(Math.max(cyfry - 1 - rzad, 0), 6));
}

const zJednostka = (tekst: string, jednostka: string): string =>
  tekst === '–' || jednostka === '' ? tekst : `${tekst}${jednostka === '%' ? '' : '\u202f'}${jednostka}`;

/** Wartość i granica z tą samą dokładnością, żeby dało się je porównać wzrokiem. */
export function zapiszPare(wartosc: number, granica: number, jednostka: string): { wartosc: string; granica: string } {
  const wielkosc = jednostka === 'mm' ? wielkoscMilimetrow(granica) : WIELKOSC_JEDNOSTKI[jednostka];
  const jeden = (v: number) => (wielkosc ? liczba(v, wielkosc) : zapisz(v, Number.isFinite(granica) ? granica : v, 3));
  return { wartosc: jeden(wartosc), granica: zJednostka(jeden(granica), jednostka) };
}

/** Wynik kroku: cztery cyfry znaczące, a liczby całkowite bez przecinka. */
export const zapiszWynik = (wynik: number, jednostka: string): string =>
  zJednostka(zapisz(wynik, wynik, Number.isInteger(wynik) ? 1 : 4), jednostka);

/** Znak, który naprawdę zachodzi między wartością a granicą. */
export function relacja(wartosc: number, granica: number, warunek: 'max' | 'min'): string {
  if (warunek === 'max') return wartosc <= granica ? '≤' : '>';
  return wartosc >= granica ? '≥' : '<';
}
