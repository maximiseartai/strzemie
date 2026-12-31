import { doMiejsc } from '@strzemie/silnik/zapis';

/**
 * Wzory w pliku zadania: liczby, symbole parametrów, + - * / i nawiasy. Nic więcej, więc plik od obcej osoby nie może niczego uruchomić.
 * Czyta je własny rozbiór, bez `eval` i bez wyrażeń, które JavaScript mógłby zrozumieć po swojemu.
 */
export type Wartosc = number | string | boolean;
export type Wartosci = Readonly<Record<string, Wartosc>>;

/** Dłuższy wzór to pomyłka albo próba zawieszenia programu głęboko zagnieżdżonymi nawiasami. */
export const NAJDLUZSZY_WZOR = 200;
/** Wynik zaokrąglamy do 0,001, bo z taką dokładnością liczba stoi na kartce. Student liczy więc z dokładnie tych samych danych co program. */
export const MIEJSCA = 3;

export class BladWzoru extends Error {}

export const zaokraglij = (v: number): number => doMiejsc(v, MIEJSCA);

/** Wartość wpisana wprost albo policzona ze wzoru zaczynającego się od „=”. */
export function wartoscPola(zapis: Wartosc, parametry: Wartosci): Wartosc {
  if (typeof zapis !== 'string' || !zapis.startsWith('=')) return zapis;
  const wzor = zapis.slice(1).trim();
  // Sam symbol przekazuje też tekst, na przykład klasę betonu.
  if (Object.hasOwn(parametry, wzor)) return parametry[wzor]!;
  return oblicz(wzor, parametry);
}

export function oblicz(wzor: string, parametry: Wartosci): number {
  const wynik = rozbierz(wzor, (symbol) => {
    const v = Object.hasOwn(parametry, symbol) ? parametry[symbol] : undefined;
    if (typeof v !== 'number') throw new BladWzoru(`Nie ma liczby „${symbol}” we wzorze „${wzor}”.`);
    return v;
  });
  if (!Number.isFinite(wynik)) throw new BladWzoru(`Wzór „${wzor}” dzieli przez zero.`);
  return zaokraglij(wynik);
}

/** Symbole użyte we wzorze. Rzuca `BladWzoru`, gdy zapis jest niepoprawny. */
export function symbole(zapis: Wartosc): string[] {
  if (typeof zapis !== 'string' || !zapis.startsWith('=')) return [];
  const uzyte = new Set<string>();
  rozbierz(zapis.slice(1).trim(), (s) => { uzyte.add(s); return 1; });
  return [...uzyte];
}

function rozbierz(wzor: string, wartosc: (symbol: string) => number): number {
  if (wzor.length > NAJDLUZSZY_WZOR) throw new BladWzoru(`Wzór ma ponad ${NAJDLUZSZY_WZOR} znaków.`);
  const znaki = wzor.match(/\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9_]*|\S/g) ?? [];
  let i = 0;
  const niezrozumialy = () => new BladWzoru(`Nie rozumiem wzoru „${wzor}”. Można używać liczb, symboli, + - * / i nawiasów.`);
  const czynnik = (): number => {
    const z = znaki[i++];
    if (z === undefined) throw niezrozumialy();
    if (z === '-') return -czynnik();
    if (z === '(') {
      const w = suma();
      if (znaki[i++] !== ')') throw niezrozumialy();
      return w;
    }
    if (/^\d/.test(z)) return Number(z);
    if (/^[A-Za-z]/.test(z)) return wartosc(z);
    throw niezrozumialy();
  };
  const iloczyn = (): number => {
    let w = czynnik();
    while (znaki[i] === '*' || znaki[i] === '/') w = znaki[i++] === '*' ? w * czynnik() : w / czynnik();
    return w;
  };
  const suma = (): number => {
    let w = iloczyn();
    while (znaki[i] === '+' || znaki[i] === '-') w = znaki[i++] === '+' ? w + iloczyn() : w - iloczyn();
    return w;
  };
  const w = suma();
  if (i !== znaki.length) throw niezrozumialy();
  return w;
}
