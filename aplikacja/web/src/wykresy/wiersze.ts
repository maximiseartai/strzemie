/** Dane wykresów jako tabela: co 0,1 L i w miejscach charakterystycznych. */
import type { Tablica } from '@strzemie/silnik';
import { liczba, type Wielkosc } from '../format.ts';
import type { Miejsce } from './miejsca.ts';
import { skladoweReakcji, skrajne, type ReakcjaPodpory } from './reakcje.ts';
import { wartosciW, WIELKOSCI, type DaneWykresu } from './serie.ts';

export interface Kolumna {
  klucz: string;
  naglowek: string;
  jednostka: string;
  format: Wielkosc;
  y: Tablica;
}

export interface Wiersz {
  klucz: string;
  x: number;
  opis: string;
  wartosci: number[];
}

export function kolumnyTabeli(dane: readonly DaneWykresu[]): Kolumna[] {
  return dane.flatMap((d) => {
    const { symbol, jednostka, format } = WIELKOSCI[d.wielkosc];
    const kolumna = (naglowek: string, y: Tablica): Kolumna => ({ klucz: `${d.wielkosc}:${naglowek}`, naglowek, jednostka, format, y });
    const skutek = d.obwiednia ? [kolumna(`${symbol} max`, d.max), kolumna(`${symbol} min`, d.min)] : [kolumna(symbol, d.max)];
    if (d.wielkosc === 'ugiecie' || !d.granicaPlus) return skutek;
    const ujemny = d.min.some((v) => v < -0.05);
    if (d.granicaMinus && d.granicaMinus !== d.granicaPlus && ujemny) {
      return [...skutek, kolumna('nośność, dół', d.granicaPlus), kolumna('nośność, góra', d.granicaMinus)];
    }
    return [...skutek, kolumna('nośność', d.granicaPlus)];
  });
}

/** W miejscu skoku powstają dwa wiersze: tuż z lewej i tuż z prawej. */
export function wierszeTabeli(L: number, miejsca: readonly Miejsce[], kolumny: readonly Kolumna[], x: Tablica): Wiersz[] {
  const opisy = new Map<number, string[]>();
  const klucz = (v: number) => Math.round(v * 1000) / 1000;
  for (let i = 0; i <= 10; i++) opisy.set(klucz((i * L) / 10), []);
  for (const m of miejsca) {
    const lista = opisy.get(klucz(m.x)) ?? [];
    if (!lista.includes(m.opis)) lista.push(m.opis);
    opisy.set(klucz(m.x), lista);
  }
  return [...opisy].sort(([a], [b]) => a - b).flatMap(([v, opis]): Wiersz[] => {
    const pary = kolumny.map((k) => wartosciW(x, k.y, v));
    const skok = pary.some((p, i) => liczba(p.lewa, kolumny[i]!.format) !== liczba(p.prawa, kolumny[i]!.format));
    const nazwa = opis.join(', ');
    if (!skok) return [{ klucz: `${v}`, x: v, opis: nazwa, wartosci: pary.map((p) => p.prawa) }];
    const strona = (s: string) => (nazwa ? `${nazwa}, z ${s}` : `z ${s}`);
    return [
      { klucz: `${v}l`, x: v, opis: strona('lewej'), wartosci: pary.map((p) => p.lewa) },
      { klucz: `${v}p`, x: v, opis: strona('prawej'), wartosci: pary.map((p) => p.prawa) },
    ];
  });
}

/** Zwykły minus i liczba bez odstępów, tak jak czyta arkusz. */
const surowa = (v: number, format: Wielkosc): string => liczba(v, format).replace('\u2212', '-').replaceAll('\u202f', '');

/** Tekst do wklejenia w arkusz: kolumny rozdzielone tabulatorem. */
export function tekstDoSchowka(kolumny: readonly Kolumna[], wiersze: readonly Wiersz[]): string {
  const naglowek = ['x [m]', 'miejsce', ...kolumny.map((k) => `${k.naglowek} [${k.jednostka}]`)];
  return [
    naglowek,
    ...wiersze.map((w) => [surowa(w.x, 'polozenie'), w.opis, ...w.wartosci.map((v, i) => surowa(v, kolumny[i]!.format))]),
  ].map((w) => w.join('\t')).join('\n');
}

export const reakcjeDoSchowka = (reakcje: readonly ReakcjaPodpory[], odCzego: string): string => [
  ['x [m]', `reakcje podpór, ${odCzego}`, 'najmniejsza', 'największa'],
  ...reakcje.flatMap(({ podpora, zakres }) => skladoweReakcji(zakres).map((s) =>
    [surowa(podpora.x, 'polozenie'), `${podpora.id}, ${s.nazwa} [${s.jednostka}]`, ...skrajne(zakres, s).map((v) => surowa(v, s.format))])),
].map((w) => w.join('\t')).join('\n');
