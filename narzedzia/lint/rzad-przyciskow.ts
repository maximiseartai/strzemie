import { posix } from 'node:path';

import { bezKomentarzy, STYLE_STRONY } from './odstepy.ts';
import type { Uwaga } from './reszta.ts';

export const RZAD_PRZYCISKOW = 'repo/rzad-przyciskow-sie-zawija';

const IMPORT_STYLU = /^import (\w+) from '(\.[^']+\.module\.css)';$/gmu;

const OTWARCIE = /<([a-z]\w*)\b[^<>]*?className=\{(\w+)\.(\w+)\}[^<>]*>/gu;

const Z_NAPISEM = /<(?:Przycisk|Kopiuj|Segmenty)\b(?![^<>]*(?:\bikona=|\bwariant="cichy"))/gu;

const BLOK = /([^{}]+)\{([^{}]*)\}/gu;

const RZAD = /\bdisplay\s*:\s*(?:inline-)?flex\b/u;

const NIE_SCISKA = /\bflex-wrap\s*:\s*wrap\b|\bflex-direction\s*:\s*column\b|\bflex-flow\s*:/u;

function deklaracjeKlasy(styl: string, klasa: string): string {
  const koncowa = new RegExp(String.raw`\.${klasa}\s*(?:,|$)`, 'u');

  return [...bezKomentarzy(styl).matchAll(BLOK)].flatMap(({ 1: selektory = '', 2: deklaracje = '' }) => (koncowa.test(selektory.trim()) ? [deklaracje] : [])).join(';');
}

function wnetrze(tresc: string, znacznik: string, od: number): string {
  const granice = new RegExp(String.raw`<${znacznik}\b[^<>]*>|</${znacznik}>`, 'gu');
  granice.lastIndex = od;
  let glebokosc = 1;

  for (let m = granice.exec(tresc); m !== null; m = granice.exec(tresc)) {
    if (!m[0].endsWith('/>')) glebokosc += m[0].startsWith('</') ? -1 : 1;

    if (glebokosc === 0) return tresc.slice(od, m.index);
  }

  return '';
}

export function sprawdzRzedyPrzyciskow(plik: string, wczytaj: () => string, styl: (sciezka: string) => string): Uwaga[] {
  if (!plik.startsWith(STYLE_STRONY) || !plik.endsWith('.tsx')) return [];
  const tresc = wczytaj();
  const style = new Map([...tresc.matchAll(IMPORT_STYLU)].map(({ 1: nazwa = '', 2: sciezka = '' }) => [nazwa, posix.join(posix.dirname(plik), sciezka)]));

  return [...tresc.matchAll(OTWARCIE)].flatMap(({ index, 0: otwarcie, 1: znacznik = '', 2: nazwa = '', 3: klasa = '' }) => {
    const sciezka = style.get(nazwa);

    if (sciezka === undefined || otwarcie.endsWith('/>')) return [];

    if ([...wnetrze(tresc, znacznik, index + otwarcie.length).matchAll(Z_NAPISEM)].length < 2) return [];
    const deklaracje = deklaracjeKlasy(styl(sciezka), klasa);

    return RZAD.test(deklaracje) && !NIE_SCISKA.test(deklaracje) ? [{
      plik, linia: tresc.slice(0, index).split('\n').length, regula: RZAD_PRZYCISKOW, wartosc: 1,
      powod: `.${klasa} trzyma kilka przycisków w jednym rzędzie bez flex-wrap: wrap. W węższym oknie napisy wyjdą poza przyciski. Weź Przyciski z ui/ albo dodaj zawijanie.`,
    }] : [];
  });
}
