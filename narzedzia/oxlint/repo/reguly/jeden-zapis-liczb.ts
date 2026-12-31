import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const KOD_PROGRAMU = /(?:^|\/)(?:pakiety|aplikacja)\/[^/]+\/src\//u;

const JEDYNE_MIEJSCE_ZAPISU = /(?:^|\/)pakiety\/silnik\/src\/zapis\.ts$/u;

const METODY_ZAPISU = new Set(['toFixed', 'toPrecision', 'toExponential', 'toLocaleString']);

function zapisujeLiczbe({ callee, arguments: argumenty }: ESTree.CallExpression): boolean {
  if (callee.type !== 'MemberExpression' || callee.property.type !== 'Identifier') {
    return false;
  }

  const [co, naCo] = argumenty;

  return (
    METODY_ZAPISU.has(callee.property.name) ||
    (callee.property.name === 'replace' && co?.type === 'Literal' && co.value === '.' && naCo?.type === 'Literal' && (naCo.value === ',' || naCo.value === '{,}'))
  );
}

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Liczba zamienia się na tekst w jednym miejscu, więc wszędzie ma to samo zaokrąglenie, a zero nigdy nie ma minusa.',
    },
    messages: {
      zapis: 'Zapisz liczbę funkcją z @strzemie/silnik/zapis: pl i zapis na ekran, tex do wzoru, zKropka do rysunku i klucza, doMiejsc do liczby.',
    },
  },
  createOnce(context) {
    return {
      before() {
        const plik = context.filename.replaceAll('\\', '/');

        return KOD_PROGRAMU.test(plik) && !JEDYNE_MIEJSCE_ZAPISU.test(plik);
      },
      CallExpression(wezel) {
        if (zapisujeLiczbe(wezel)) {
          context.report({ node: wezel, messageId: 'zapis' });
        }
      },
      MemberExpression(wezel) {
        if (wezel.object.type === 'Identifier' && wezel.object.name === 'Intl' && wezel.property.type === 'Identifier' && wezel.property.name === 'NumberFormat') {
          context.report({ node: wezel, messageId: 'zapis' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'własne zaokrąglenie liczby', plik: 'pakiety/a/src/nowy.ts', tresc: "export const m = (v: number): string => v.toFixed(2);\n" },
  { nazwa: 'własny przecinek w liczbie', plik: 'pakiety/a/src/nowy.ts', tresc: "export const m = (v: number): string => String(v).replace('.', ',');\n" },
  { nazwa: 'własny format liczb', plik: 'aplikacja/web/src/nowy.ts', tresc: "export const f = new Intl.NumberFormat('pl-PL');\n" },
];
