import { bezKomentarzy, STYLE_STRONY } from './odstepy.ts';
import type { Uwaga } from './reszta.ts';

export const PRZEWIJANIE = 'repo/przewijanie-trzyma-napisy';

const BLOK = /([^{}]+)\{([^{}]*)\}/gu;

const PRZEWIJA = /\boverflow(?:-[xy])?\s*:\s*(?:auto|scroll)\b/u;

const MA_POZYCJE = /\bposition\s*:\s*(?:relative|absolute|fixed|sticky)\b/u;

const W_NAWIASIE = /\([^()]*\)/gu;

function klasy(selektory: string): string[] {
  return selektory.replaceAll(W_NAWIASIE, '').split(',').map((selektor) => {
    const ostatni = selektor.trim().split(/[\s>+~]+/u).at(-1) ?? '';

    return /\.[\w-]+/u.exec(ostatni)?.[0] ?? ostatni;
  });
}

export function sprawdzPrzewijanie(plik: string, wczytaj: () => string): Uwaga[] {
  if (!plik.startsWith(STYLE_STRONY) || !plik.endsWith('.css')) return [];

  const tresc = bezKomentarzy(wczytaj());
  const bloki = [...tresc.matchAll(BLOK)].map(({ index, 1: selektory = '', 2: deklaracje = '' }) => ({ poczatek: index + selektory.length, klasy: klasy(selektory), deklaracje }));
  const zPozycja = new Set(bloki.flatMap((blok) => (MA_POZYCJE.test(blok.deklaracje) ? blok.klasy : [])));

  return bloki.flatMap((blok) => {
    const bezPozycji = PRZEWIJA.test(blok.deklaracje) ? blok.klasy.filter((klasa) => !zPozycja.has(klasa)) : [];

    return bezPozycji.length === 0 ? [] : [{
      plik, linia: tresc.slice(0, blok.poczatek).split('\n').length, regula: PRZEWIJANIE, wartosc: 1,
      powod: `${bezPozycji.join(', ')} przewija się bez position. Dodaj position: relative, bo napisy dla czytnika uciekną z tego obszaru i ekran da się przewinąć w pustkę.`,
    }];
  });
}
