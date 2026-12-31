/** Klucz do arkusza: średnik między kolumnami, przecinek w liczbach i znacznik UTF-8, tak jak czyta polski Excel. */
import { wielkosciZadania, type Zadanie } from './format.ts';
import type { Wariant } from './warianty.ts';
import type { Wartosc } from './wzor.ts';
import { doArkusza, doCyfr } from '@strzemie/silnik/zapis';

/** Arkusz wykonuje pole, które zaczyna się od takiego znaku, a tekst w pliku zadania mógł napisać ktoś obcy. */
const jakTekst = (t: string): string => (/^[=+\-@\t\r]/.test(t) ? `'${t}` : t);
const pole = (t: string): string => (/[;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t);
const komorka = (v: Wartosc | undefined): string => {
  if (typeof v === 'number') return Number.isFinite(v) ? doArkusza(doCyfr(v, 8)) : '';
  return v === undefined ? '' : pole(jakTekst(String(v)));
};

export function csvKlucza(zadanie: Zadanie, warianty: readonly Wariant[]): string {
  const symbole = Object.keys(zadanie.parametry);
  const wielkosci = new Map(wielkosciZadania(zadanie).map((w) => [w.id, w]));
  const zJednostka = (s: string, j: string | undefined) => pole(jakTekst(j ? `${s} [${j}]` : s));
  const naglowek = ['Numer', ...symbole.map((s) => zJednostka(s, zadanie.parametry[s]!.jednostka)), ...zadanie.pytania.map(({ wielkosc }) => {
    const w = wielkosci.get(wielkosc)!;
    return zJednostka(symbolWZapisie(w.symbol, zadanie), w.jednostka);
  })];
  const wiersze = warianty.map((w) => [String(w.numer), ...symbole.map((s) => komorka(w.parametry[s])), ...zadanie.pytania.map((p) => komorka(w.wyniki[p.wielkosc]))]);
  return `\ufeff${[naglowek, ...wiersze].map((r) => `${r.join(';')}\r\n`).join('')}`;
}

/** Na części zajęć siła poprzeczna to T. */
export const symbolWZapisie = (symbol: string, { zapis }: Pick<Zadanie, 'zapis'>): string => (zapis.poprzeczna === 'T' ? symbol.replace(/^V(?=_)/, 'T') : symbol);
