import { bezKomentarzy, STYLE_STRONY } from './odstepy.ts';
import type { Uwaga } from './reszta.ts';

export const WARSTWA_STOI = 'repo/warstwa-stoi';

const BLOK = /([^{}]+)\{([^{}]*)\}/gu;

const POJAWIA_SIE = /\[data-(?:starting|ending)-style\]/u;

const ODJEZDZA_ZA_PALCEM = /\[data-swipe-direction/u;

const RUSZA_TRESC = /(?:^|[;\s])(transform|translate|scale|rotate|zoom|inset(?:-[a-z-]+)?|top|right|bottom|left|margin(?:-[a-z-]+)?|padding(?:-[a-z-]+)?|(?:max-|min-)?(?:width|height)|font-size)\s*:/gu;

export function sprawdzWarstwy(plik: string, wczytaj: () => string): Uwaga[] {
  if (!plik.startsWith(STYLE_STRONY) || !plik.endsWith('.css')) return [];
  const tresc = bezKomentarzy(wczytaj());

  return [...tresc.matchAll(BLOK)].flatMap(({ index, 1: selektory = '', 2: deklaracje = '' }) => {
    if (!POJAWIA_SIE.test(selektory) || ODJEZDZA_ZA_PALCEM.test(selektory)) return [];

    return [...deklaracje.matchAll(RUSZA_TRESC)].map(({ index: gdzie, 1: wlasnosc = '' }) => ({
      plik, linia: tresc.slice(0, index + selektory.length + 1 + gdzie).split('\n').length + (deklaracje[gdzie] === '\n' ? 1 : 0), regula: WARSTWA_STOI, wartosc: 1,
      powod: `Warstwa, która się pojawia, przyjmuje już kliknięcia, więc nie może zmieniać ${wlasnosc}: kto naciśnie pozycję, puści przycisk nad inną. Zostaw samą przezroczystość.`,
    }));
  });
}
