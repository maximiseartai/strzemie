import type { Uwaga } from './reszta.ts';

export const ODSTEP = 'repo/odstep-spoza-skali';

export const RAMKA = 'repo/ramka-spoza-skali';

export const PROMIEN = 'repo/promien-spoza-skali';

export const STYLE_STRONY = 'aplikacja/web/src/';

export const PLIK_SKALI = `${STYLE_STRONY}styl/tokeny.css`;

const DEKLARACJA = /(?<=[;{]\s*)([a-z-]+)\s*:\s*([^;{}]+)/gu;

const WLASNOSC_ODSTEPU = /^(?:margin|padding)(?:-|$)|^(?:row-|column-)?gap$/u;

const WLASNOSC_RAMKI = /^(?:border|outline)(?:-(?:top|right|bottom|left|block|inline|block-start|block-end|inline-start|inline-end))?(?:-(?:width|style))?$|^box-shadow$/u;

const WLASNOSC_PROMIENIA = /^border(?:-[a-z]+)*-radius$/u;

const ZE_SKALI = /var\(--(?:odstep-(?:rzeczy|kontrolki|grupy|czesci|konca)|brzeg|cel|pole|znak)\)|env\([\w-]+\)|\b\d+(?:\.\d+)?mm\b/gu;

const DZIALANIA = /\b(?:calc|max|min|auto|inherit)\b|!important|(?<![\w.-])-?\d+(?:\.\d+)?(?![\w.%])|[\s()+*/,-]/gu;

const RAMKI = /var\(--(?:linia|linia-mocna|ramka|ramka-[a-z]+|obrys|otoczka|cien)\)|\b(?:none|inherit)\b|(?<![\w.])0(?![\w.])|[\s,]/gu;

const PROMIENIE = /var\(--r(?:-chwyt)?\)|\b(?:inherit)\b|(?<![\w.])0(?![\w.])|\s/gu;

interface Regula {
  readonly nazwa: string;
  readonly dotyczy: RegExp;
  readonly dozwolone: readonly RegExp[];
  readonly rada: string;
}

const REGULY: readonly Regula[] = [
  { nazwa: ODSTEP, dotyczy: WLASNOSC_ODSTEPU, dozwolone: [ZE_SKALI, DZIALANIA], rada: 'Weź odstęp ze skali w styl/tokeny.css: rzeczy 4, kontrolki 8, grupy 16, czesci 24, konca 40 px. Dawne --o-1 do --o-5 to te same odstępy w tej kolejności.' },
  { nazwa: RAMKA, dotyczy: WLASNOSC_RAMKI, dozwolone: [RAMKI], rada: 'Weź linię albo ramkę ze skali w styl/tokeny.css: cienka dzieli, ramka czeka na wartość, gruba jest wybrana.' },
  { nazwa: PROMIEN, dotyczy: WLASNOSC_PROMIENIA, dozwolone: [PROMIENIE], rada: 'Są dwa promienie: --r, a dla tego, co się chwyta, --r-chwyt.' },
];

export const bezKomentarzy = (tresc: string): string => tresc.replaceAll(/\/\*[\s\S]*?\*\//gu, (komentarz) => komentarz.replaceAll(/[^\n]/gu, ' '));

export function sprawdzOdstepy(plik: string, wczytaj: () => string): Uwaga[] {
  if (!plik.startsWith(STYLE_STRONY) || !plik.endsWith('.css') || plik === PLIK_SKALI) return [];

  const tresc = bezKomentarzy(wczytaj());

  return [...tresc.matchAll(DEKLARACJA)].flatMap(({ index, 1: wlasnosc = '', 2: wartosc = '' }) => {
    const regula = REGULY.find(({ dotyczy }) => dotyczy.test(wlasnosc));

    if (regula === undefined || regula.dozwolone.reduce((reszta, wzor) => reszta.replaceAll(wzor, ' '), wartosc).trim() === '') return [];

    return [{ plik, linia: tresc.slice(0, index).split('\n').length, regula: regula.nazwa, powod: `${wlasnosc}: ${wartosc.trim()}. ${regula.rada}`, wartosc: 1 }];
  });
}
