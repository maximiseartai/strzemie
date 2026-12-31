import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const RACHUNEK = /\/pakiety\/(?!narzedzia\/)[^/]+\/src\//;

const KLASA_LICZBY = '/pakiety/silnik/src/liczba.ts';

const ULAMEK = /\d\{,\}\d/;

const SZABLONY = new Set(['podstaw', 'czlon']);

function jestBrakiemZrodla({ callee, arguments: argumenty }: ESTree.CallExpression): boolean {
  if (callee.type === 'Identifier') return callee.name === 'bezZrodel';

  if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier' || callee.object.name !== 'Liczba' || callee.property.type !== 'Identifier') return false;
  const zrodla = argumenty.at(-1);

  return callee.property.name === 'bezZrodla' || (callee.property.name === 'zRachunku' && zrodla?.type === 'ArrayExpression' && zrodla.elements.length === 0);
}

const jestPolemPodstawienia = ({ key, computed }: Pick<ESTree.ObjectProperty, 'key' | 'computed'>): boolean =>
  !computed && ((key.type === 'Identifier' && key.name === 'podstawienie') || (key.type === 'Literal' && key.value === 'podstawienie'));

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Krok rachunku podaje razem z liczbą jej źródła, więc na ekranie da się przejść od wyniku do danych.',
    },
    messages: {
      tekst: 'Podstawienie napisane tekstem gubi źródła liczb. Napisz ...podstaw`\\frac{${a}}{${b}}` z pakiety/silnik/src/liczba.ts, a liczby weź z Liczba.dane, Liczba.zKroku albo Liczba.zNormy.',
      brak: 'Tu droga liczby się urywa. Podaj jej źródła, a gdy naprawdę nie da się ich znać, powiększ dług w narzedzia/lint/dlug.json.',
      wspolczynnik: 'Ułamek wpisany w tekst wzoru nie mówi, skąd jest. Wstaw go przez Liczba.zNormy z punktem normy.',
    },
  },
  createOnce(context) {
    return {
      before() {
        const plik = context.filename.replaceAll('\\', '/');

        return RACHUNEK.test(plik) && !plik.endsWith(KLASA_LICZBY);
      },
      ObjectExpression(wezel) {
        for (const pole of wezel.properties) {
          if (pole.type === 'Property' && jestPolemPodstawienia(pole)) context.report({ node: pole, messageId: 'tekst' });
        }
      },
      CallExpression(wezel) {
        if (jestBrakiemZrodla(wezel)) context.report({ node: wezel, messageId: 'brak' });
      },
      TaggedTemplateExpression({ tag, quasi }) {
        if (tag.type !== 'Identifier' || !SZABLONY.has(tag.name)) return;

        for (const tekst of quasi.quasis) if (ULAMEK.test(tekst.value.raw)) context.report({ node: tekst, messageId: 'wspolczynnik' });
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'krok z podstawieniem napisanym tekstem', plik: 'pakiety/silnik/src/sgn/nowy.ts', tresc: "export const krok = { symbol: 'd', podstawienie: '500 - 40' };\n" },
  { nazwa: 'krok z podstawieniem przepisanym ze zmiennej', plik: 'pakiety/klimat/src/nowy.ts', tresc: "export const krok = (podstawienie: string) => ({ symbol: 'd', podstawienie });\n" },
  { nazwa: 'krok, który przyznaje się do braku źródeł', plik: 'pakiety/silnik/src/sgn/nowy.ts', tresc: "export const krok = { symbol: 'd', ...bezZrodel('Suma przypadków.', '460') };\n" },
  { nazwa: 'liczba bez źródła', plik: 'pakiety/silnik/src/sgn/nowy.ts', tresc: "export const d = Liczba.bezZrodla('Wysokość użyteczna', 460, 'mm');\n" },
  { nazwa: 'rachunek z pustą listą źródeł', plik: 'pakiety/silnik/src/sgn/nowy.ts', tresc: "export const d = Liczba.zRachunku('Wysokość użyteczna', 460, 'mm', []);\n" },
  { nazwa: 'współczynnik normy wpisany w tekst wzoru', plik: 'pakiety/silnik/src/sgn/nowy.ts', tresc: 'export const krok = podstaw`0{,}9 \\cdot ${d}`;\n' },
];
