/** Gdzie na rysunku stoją wymiary i co się dzieje, gdy ktoś pociągnie za ich koniec. */
import { geometriaPrzekroju, type Przekroj, type Punkt } from '@strzemie/silnik';
import type { KluczWymiaru } from './ksztalt.ts';

/** Strona ekranu, na którą odsuwamy linię od betonu. null = linia leży w betonie. */
export type Bok = 'lewo' | 'prawo' | 'gora' | 'dol' | null;

export interface LiniaWymiarowa {
  klucz: KluczWymiaru;
  /** Litera i indeks, na przykład h i f. */
  symbol: readonly [string, string];
  /** Koniec, który stoi w miejscu, mm. */
  od: Punkt;
  /** Koniec z uchwytem, mm. */
  do: Punkt;
  /** O ile mm rośnie wymiar, gdy uchwyt przesunie się o 1 mm w stronę dodatnich y albo z. W symetrycznej szerokości rusza się też druga strona. */
  mnoznik: 1 | -1 | 2 | -2;
  bok: Bok;
}

/** Dodatnie z jest na rysunku po lewej, więc uchwyt symetrycznej szerokości stoi przy ujemnym, po prawej. */
const szerokosc = (klucz: KluczWymiaru, symbol: LiniaWymiarowa['symbol'], b: number, y: number, bok: Bok): LiniaWymiarowa =>
  ({ klucz, symbol, od: { y, z: b / 2 }, do: { y, z: -b / 2 }, mnoznik: -2, bok });

const wysokosc = (h: number, z: number, bok: Bok): LiniaWymiarowa =>
  ({ klucz: 'h', symbol: ['h', ''], od: { y: 0, z }, do: { y: h, z }, mnoznik: 1, bok });

/** Grubość półki albo płyty. Uchwyt jest przy wewnętrznej krawędzi, bo zewnętrzna wyznacza wysokość belki. */
const grubosc = (klucz: KluczWymiaru, symbol: LiniaWymiarowa['symbol'], t: number, h: number, gora: boolean, z: number, bok: Bok): LiniaWymiarowa =>
  ({ klucz, symbol, od: { y: gora ? h : 0, z }, do: { y: gora ? h - t : t, z }, mnoznik: gora ? -1 : 1, bok });

export function linieWymiarowe(p: Przekroj): LiniaWymiarowa[] {
  const { od, do: dokad } = geometriaPrzekroju(p).szerokoscCalkowita;
  const { h } = p;
  switch (p.ksztalt) {
    case 'prostokat':
      return [wysokosc(h, dokad, 'lewo'), szerokosc('b', ['b', ''], p.b, 0, 'dol')];
    case 'trapezowy':
      return [wysokosc(h, dokad, 'lewo'), szerokosc('bg', ['b', 'g'], p.bg, h, 'gora'), szerokosc('bd', ['b', 'd'], p.bd, 0, 'dol')];
    case 'teowy': {
      const gora = p.polka === 'gora';
      return [
        wysokosc(h, dokad, 'lewo'), szerokosc('bw', ['b', 'w'], p.bw, gora ? 0 : h, gora ? 'dol' : 'gora'),
        szerokosc('bf', ['b', gora ? 'eff' : 'f'], p.bf, gora ? h : 0, gora ? 'gora' : 'dol'), grubosc('hf', ['h', 'f'], p.hf, h, gora, od, 'prawo'),
      ];
    }
    case 'katowy': {
      const gora = p.polka === 'gora';
      const znak = p.strona === 'prawa' ? 1 : -1;
      const yPolki = gora ? h : 0;
      const naLewo = znak > 0;
      return [
        wysokosc(h, naLewo ? od : dokad, naLewo ? 'prawo' : 'lewo'), szerokosc('bw', ['b', 'w'], p.bw, gora ? 0 : h, gora ? 'dol' : 'gora'),
        {
          klucz: 'bf', symbol: ['b', 'f'], od: { y: yPolki, z: (-znak * p.bw) / 2 }, do: { y: yPolki, z: znak * (p.bf - p.bw / 2) },
          mnoznik: znak, bok: gora ? 'gora' : 'dol',
        },
        grubosc('hf', ['h', 'f'], p.hf, h, gora, naLewo ? dokad : od, naLewo ? 'lewo' : 'prawo'),
      ];
    }
    case 'dwuteowy':
      return [
        wysokosc(h, dokad, 'lewo'), szerokosc('bw', ['b', 'w'], p.bw, (p.hd + h - p.hg) / 2, null),
        szerokosc('bg', ['b', 'g'], p.bg, h, 'gora'), grubosc('hg', ['h', 'g'], p.hg, h, true, od, 'prawo'),
        szerokosc('bd', ['b', 'd'], p.bd, 0, 'dol'), grubosc('hd', ['h', 'd'], p.hd, h, false, od, 'prawo'),
      ];
    case 'skrzynkowy':
      return [
        wysokosc(h, dokad, 'lewo'), szerokosc('b', ['b', ''], p.b, 0, 'dol'),
        // Prawa ścianka. Jej wewnętrzna krawędź idzie w stronę środka, czyli dodatnich z.
        { klucz: 'tw', symbol: ['t', 'w'], od: { y: h / 2, z: -p.b / 2 }, do: { y: h / 2, z: -p.b / 2 + p.tw }, mnoznik: 1, bok: null },
        grubosc('tg', ['t', 'g'], p.tg, h, true, od, 'prawo'), grubosc('td', ['t', 'd'], p.td, h, false, od, 'prawo'),
      ];
    default:
      return p satisfies never;
  }
}
