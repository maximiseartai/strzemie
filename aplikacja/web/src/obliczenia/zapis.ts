/** Zapis liczb i zdań, które przychodzą z silnika jako zwykły tekst. */
import { liczba, zapis, type Wielkosc } from '../format.ts';

const WIELKOSC_JEDNOSTKI: Record<string, Wielkosc> = {
  kNm: 'moment', kN: 'sila', 'kN/m': 'liniowe', MPa: 'sigmaBetonu', '‰': 'promile', 'cm²': 'pole', m: 'polozenie',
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

/** Czas w pożarze w dół do 5 minut, jak w zdaniach silnika. Klasy R i tak są wielokrotnościami piątki. */
const minuty = (v: number): string => zapis(Math.floor(v / 5) * 5, 0);

/** Wartość i granica z tą samą dokładnością, żeby dało się je porównać wzrokiem. */
export function zapiszPare(wartosc: number, granica: number, jednostka: string): { wartosc: string; granica: string } {
  const wielkosc = jednostka === 'mm' ? wielkoscMilimetrow(granica) : WIELKOSC_JEDNOSTKI[jednostka];
  const jeden = (v: number) => (jednostka === 'min' ? minuty(v) : wielkosc ? liczba(v, wielkosc) : zapisz(v, Number.isFinite(granica) ? granica : v, 3));
  const rozne = Math.abs(wartosc - granica) > 1e-6 * Math.abs(granica) && jednostka !== 'min';
  // „24,0 przy dopuszczalnych 24,0” nic nie mówi, więc tuż przy granicy dokładamy cyfr, aż różnicę będzie widać.
  const dokladniej = rozne && jeden(wartosc) === jeden(granica) ? [2, 3, 4].find((m) => zapis(wartosc, m) !== zapis(granica, m)) : undefined;
  const para = (v: number) => (dokladniej === undefined ? jeden(v) : zapis(v, dokladniej));
  return { wartosc: para(wartosc), granica: zJednostka(para(granica), jednostka) };
}

/** Wynik kroku: cztery cyfry znaczące, a liczby całkowite bez przecinka. */
const RESZTA_PO_ZAOKRAGLENIACH = 1e-10;

export const zapiszWynik = (wynik: number, jednostka: string): string => {
  const v = Math.abs(wynik) < RESZTA_PO_ZAOKRAGLENIACH ? 0 : wynik;

  return zJednostka(zapisz(v, v, Number.isInteger(v) ? 1 : 4), jednostka);
};

/** Znak, który naprawdę zachodzi między wartością a granicą. */
export function relacja(wartosc: number, granica: number, warunek: 'max' | 'min'): string {
  if (warunek === 'max') return wartosc <= granica ? '≤' : '>';
  return wartosc >= granica ? '≥' : '<';
}

const JEDNOSTKA = String.raw`(?:mm²|cm²|mm|cm|kNm|kN/m|kN|MPa|m)(?![\p{L}²])`;

/** Średnica dostaje swój znak, a liczba nie rozstaje się z jednostką na końcu wiersza. */
export const zapiszTekst = (tekst: string): string => tekst
  .replace(/\bfi (?=\d)/g, '⌀')
  .replace(/(?<=\p{L}) = (?=[\d\u2212-])/gu, '\u00a0=\u00a0')
  .replace(new RegExp(String.raw`(?<=\d) (?=${JEDNOSTKA})`, 'gu'), '\u202f');

/**
 * Silnik dopisuje do spełnionego warunku „Zapas 27%”. Obok stoi już wykorzystanie 73%, a zapas znaczy w odpowiedzi co innego:
 * o ile może wzrosnąć całe obciążenie. Dwie różne liczby pod jedną nazwą wyglądałyby na błąd.
 */
export const bezZapasu = (opis: string): string => opis.replace(/ ?Zapas \d+%\.(?= |$)/, '');

/** Symbole z indeksem, które silnik zapisuje podkreśleniem: a_l, f_ck, h_c,ef. */
export function rozbijTekst(tekst: string): { tekst: string; indeks?: string }[] {
  const wynik: { tekst: string; indeks?: string }[] = [];
  let od = 0;
  const calosc = zapiszTekst(tekst);
  for (const m of calosc.matchAll(/_((?:[A-Za-z0-9]+,)*[A-Za-z0-9]+)/g)) {
    wynik.push({ tekst: calosc.slice(od, m.index), indeks: m[1]! });
    od = m.index + m[0].length;
  }
  if (od < calosc.length) wynik.push({ tekst: calosc.slice(od) });
  return wynik;
}
