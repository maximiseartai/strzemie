/** Liczby, zakresy i zdania zadania. Dane mają tyle miejsc, ile naprawdę mają, bo student liczy z tego, co widzi. */
import type { Ocena, Parametr, Pole, PowodOdrzucenia, Wartosc, Wielkosc, Zadanie } from '@strzemie/zadania';
import { symbolWZapisie, wielkosciZadania } from '@strzemie/zadania';
import { klucze, wymagane } from '@strzemie/silnik/krotki';
import { odmiana } from '../dane/opisy.ts';
import { zapis } from '../format.ts';
import { zapisKrotko } from '@strzemie/silnik/zapis';


export const wartosc = (v: Wartosc): string => (typeof v === 'number' ? zapisKrotko(v, 3) : String(v));
export const zJednostka = (v: Wartosc, jednostka = ''): string => `${wartosc(v)}${jednostka && `\u202f${jednostka}`}`;

export const parametrZ = ({ parametry }: Pick<Zadanie, 'parametry'>, symbol: string): Parametr => wymagane(parametry[symbol], `zmienna ${symbol}`);

export function wielkoscZ(zadanie: Zadanie): (id: string) => Wielkosc {
  const znane = new Map(wielkosciZadania(zadanie).map((w) => [w.id, w]));

  return (id) => wymagane(znane.get(id), `wielkość ${id}`);
}

/** Zakres zmiennej, na przykład „5 do 7 m” albo „C25/30, C30/37”. */
export function zakresParametru(p: Parametr): string {
  if (!p.z) return `${wartosc(wymagane(p.od, 'początek zakresu'))} do ${zJednostka(wymagane(p.do, 'koniec zakresu'), p.jednostka)}`;

  return `${p.z.length > 3 ? [p.z[0], p.z.at(-1)].map((v) => wartosc(wymagane(v, 'wartość do wyboru'))).join(' do ') : p.z.map(wartosc).join(', ')}${p.jednostka ? `\u202f${p.jednostka}` : ''}`;
}

export const wartoscPola = (p: Pole): string => zJednostka(p.wartosc, p.jednostka);

/** Wynik z tyloma cyframi znaczącymi, ile ma klucz. */
export function wynik(v: number | undefined, cyfry: number): string {
  if (v === undefined || !Number.isFinite(v)) return '–';
  const rzad = Math.abs(v) < 1e-9 ? 0 : Math.floor(Math.log10(Math.abs(v)));
  return zapis(v, Math.min(Math.max(cyfry - 1 - rzad, 0), 6));
}

export const symbolWielkosci = (w: Pick<Wielkosc, 'symbol'>, z: Zadanie): string => symbolWZapisie(w.symbol, z);

/** Dlaczego część kombinacji odpada. Mówimy o najczęstszym powodzie. */
const POWODY: Record<PowodOdrzucenia, string> = {
  zbrojenie: 'belki nie da się zazbroić', warunek: 'wynik wychodzi poza granice', uklad: 'zmienia się schemat belki', mechanizm: 'belka nie stoi', dane: 'takich wymiarów nie ma',
};

export function odpadajace(odrzucone: Readonly<Record<PowodOdrzucenia, number>>, sprawdzonych: number): string | null {
  const [naj] = klucze(odrzucone).toSorted((a, b) => odrzucone[b] - odrzucone[a]);
  const razem = Object.values(odrzucone).reduce((s, n) => s + n, 0);
  if (!naj || razem === 0) return null;
  const procent = Math.round((100 * razem) / sprawdzonych);
  return `Odpada ${procent < 1 ? 'mniej niż 1' : procent}% kombinacji, bo ${POWODY[naj]}.`;
}

export const ileBelek = (n: number): string => `${zapis(n, 0)} ${odmiana(n, 'różna belka', 'różne belki', 'różnych belek')}`;
export const ileZmiennych = (n: number): string => (n === 0 ? 'nic się nie zmienia' : `${n} ${odmiana(n, 'zmienna', 'zmienne', 'zmiennych')}`);

/** Odpowiedź na wpisaną liczbę. `symbol` zamienia nazwę wielkości na jej znak. */
export function zdanieOceny(o: Ocena, symbol: (wielkosc: string) => string): string {
  switch (o.rodzaj) {
    case 'dobrze': return 'Zgadza się.';
    case 'dalej': return `Ten krok jest dobry. Błąd jest wcześniej, w ${symbol(o.od)}.`;
    case 'znak': return 'Dobra liczba, zły znak.';
    case 'blad': return `Typowy błąd: ${o.nazwa}.`;
    case 'jednostka': return `Zła jednostka: liczba jest ${zapis(o.razy >= 1 ? o.razy : 1 / o.razy, 0)} razy za ${o.razy >= 1 ? 'duża' : 'mała'}.`;
    case 'nie': return 'Nie zgadza się.';
    default: return o satisfies never;
  }
}
