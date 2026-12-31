import { NAJWEZSZY_PROGRAM } from '../../aplikacja/web/src/ui/najwezszy-program.ts';
import { bezKomentarzy, STYLE_STRONY } from './odstepy.ts';
import type { Uwaga } from './reszta.ts';

export const TYLKO_KOMPUTER = 'repo/tylko-komputer';

const PX_W_REM = 16;

const STRONA = /\.(?:css|html|tsx?)$/u;

const PYTA_O_POJEMNIK = /@container[^{]*/gu;

const PALEC_ZAMIAST_MYSZY = /\(\s*(?:any-)?(?:pointer\s*:\s*coarse|hover\s*:\s*none)\s*\)/gu;

const WYCIECIE_EKRANU = /\bsafe-area-inset-\w+|\bviewport-fit\s*=\s*cover|\b[\d.]+[dls]v[hw]\b/gu;

const SZEROKOSC_OKNA = /\(\s*(?:m(?:ax|in)-width\s*:|width\s*[<>]=?)\s*(?<ile>[\d.]+)(?<jednostka>r?em|px)\s*\)/gu;

const zamazane = (tresc: string): string => tresc.replaceAll(/[^\n]/gu, ' ');

const wRem = ({ ile = '', jednostka = '' }: Record<string, string | undefined>): number => Number(ile) / (jednostka === 'px' ? PX_W_REM : 1);

export function sprawdzTylkoKomputer(plik: string, wczytaj: () => string): Uwaga[] {
  if (!(plik.startsWith(STYLE_STRONY) || plik === 'aplikacja/web/index.html') || !STRONA.test(plik)) return [];

  const tresc = bezKomentarzy(wczytaj()).replaceAll(PYTA_O_POJEMNIK, zamazane);

  const zaWaskie = [...tresc.matchAll(SZEROKOSC_OKNA)].filter(({ groups = {} }) => wRem(groups) <= NAJWEZSZY_PROGRAM);

  const uwaga = (powod: string) => ({ index, 0: znalezione }: RegExpExecArray): Uwaga => ({
    plik, linia: tresc.slice(0, index).split('\n').length, regula: TYLKO_KOMPUTER, wartosc: 1, powod: `${znalezione}: ${powod}`,
  });

  return [
    ...[...tresc.matchAll(PALEC_ZAMIAST_MYSZY)].map(uwaga('program jest na komputery. Ekran dotykowy laptopa rozpoznaje się po event.pointerType.')),
    ...[...tresc.matchAll(WYCIECIE_EKRANU)].map(uwaga('okno programu nie ma wycięć ani chowanego paska adresu. Wystarczy 100% albo vh.')),
    ...zaWaskie.map(uwaga(`strona nie robi się węższa niż ${NAJWEZSZY_PROGRAM} rem, więc ten układ nigdy się nie włączy.`)),
  ];
}
