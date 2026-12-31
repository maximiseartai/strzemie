import { kawalki, podzielNaWiersze, samZnak, zWartosci, type KawalekWzoru, type Wezel } from '@strzemie/wymiana';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJWIECEJ_ZNAKOW_WZORU = 68;

const RELACJE = new Set(['=', '≤', '≥', '<', '>']);

const POJEMNIKI = new Set(['math', 'semantics', 'mrow', 'mstyle']);

const ROWNA_SIE = samZnak('=');

export interface ZapisKroku {
  readonly symbol: Wezel;
  readonly wzor: Wezel;
  readonly podstawienie: Wezel;
  readonly wartosc: string;
}

type Zapis = readonly KawalekWzoru[];

type Wiersz = readonly Zapis[];

const nazwa = (w: Wezel): string => w.nodeName.toLowerCase();

function skladniki(w: Wezel): Wezel[] {
  const dzieci = Array.from(w.childNodes).filter((d) => !['#text', 'annotation'].includes(nazwa(d)));
  const [jedyne] = dzieci;

  return jedyne && dzieci.length === 1 && POJEMNIKI.has(nazwa(jedyne)) ? skladniki(jedyne) : dzieci;
}

const tekst = (wezly: readonly Wezel[]): string => wezly.map((w) => w.textContent ?? '').join('').replaceAll(/[\s/\u2061-\u2064\u200b]/g, '');

const jestRelacja = (w: Wezel): boolean => nazwa(w) === 'mo' && RELACJE.has(tekst([w]));

const jestLiczba = (wezly: readonly Wezel[]): boolean => wezly.every((w) => nazwa(w) === 'mn' || nazwa(w) === 'mo') && /^[−+-]?[\d,.]+$/.test(tekst(wezly));

const jestStosunkiem = (wezly: readonly Wezel[]): boolean => wezly.some((w) => nazwa(w) === 'mfrac' || w.textContent === '/');

const rowna = (zapis: Zapis): Zapis => (zapis.length > 0 ? [ROWNA_SIE, ...zapis] : []);

function wierszeKroku({ symbol, wzor, podstawienie, wartosc }: ZapisKroku): Wiersz[] {
  const [s, w, p] = [skladniki(symbol).slice(0, -1), skladniki(wzor), skladniki(podstawienie)];
  const i = w.findIndex(jestRelacja);
  const [lewa, prawa] = i < 0 ? [w, []] : [w.slice(0, i), w.slice(i + 1)];
  const wynik = rowna(zWartosci(wartosc));
  const samWynik: Wiersz = [[...kawalki(s), ...wynik]];

  if (p.some(jestRelacja)) return [[kawalki(w)], [kawalki(p)], samWynik];
  const zLiczbami = jestLiczba(p) ? [] : kawalki(p);
  const policzony: Wiersz = [[...kawalki(s), ...rowna(zLiczbami), ...wynik]];
  const toSymbol = lewa.length > 0 && tekst(s).startsWith(tekst(lewa));
  const wzorNaSymbol = i < 0 ? (toSymbol ? [] : w) : prawa;

  if (i < 0 || (toSymbol && tekst([wymagane(w[i], 'wartość')]) === '=' && !prawa.some(jestRelacja))) return [[[...kawalki(s), ...rowna(jestLiczba(wzorNaSymbol) ? [] : kawalki(wzorNaSymbol))], [...rowna(zLiczbami), ...wynik]]];

  const podstawienieDajeSymbol = toSymbol || tekst(prawa) === tekst(s) || (jestStosunkiem(s) && p.length === 1 && nazwa(wymagane(p[0], 'wartość')) === 'mfrac');

  if (podstawienieDajeSymbol) return [[kawalki(w)], policzony];

  return [[kawalki(w)], ...(zLiczbami.length > 0 ? [[zLiczbami]] : []), samWynik];
}

const dlugosc = (zapis: Zapis): number => zapis.reduce((suma, k) => suma + k.znakow, 0);

export const zapisKroku = (krok: ZapisKroku): Zapis[] => wierszeKroku(krok).flatMap((wiersz) => {
  const calosc = wiersz.flat();

  return dlugosc(calosc) <= NAJWIECEJ_ZNAKOW_WZORU ? [calosc] : wiersz.flatMap((czesc) => podzielNaWiersze(czesc, NAJWIECEJ_ZNAKOW_WZORU));
});
