import { defineRule, type ESTree } from '@oxlint/plugins';

import { zrodloPunktu } from '../../../../pakiety/silnik/src/normy.ts';
import type { Przyklad } from '../przyklad.ts';

const RACHUNEK = /\/pakiety\/[^/]+\/src\//;

function poczatki(wezel: ESTree.Expression): readonly string[] {
  if (wezel.type === 'Literal') return wezel.value === null ? [] : [String(wezel.value)];

  if (wezel.type === 'TemplateLiteral') return [wezel.quasis[0]?.value.raw ?? ''];

  return wezel.type === 'ConditionalExpression' ? [...poczatki(wezel.consequent), ...poczatki(wezel.alternate)] : [];
}

const jestZnany = (poczatek: string): boolean => {
  const zrodlo = zrodloPunktu(poczatek, 'EC2-1-1:2008');

  return zrodlo.norma !== null || zrodlo.skad !== 'nieznane';
};

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Ten sam numer punktu w trzech normach znaczy co innego, więc po tekście punktu musi być widać, czyj jest.',
    },
    messages: {
      czyj: 'Nie wiadomo, z jakiej normy jest punkt „{{ punkt }}”. Zacznij od numeru, gdy to norma tego modułu, albo od nazwy z pakiety/silnik/src/normy.ts.',
    },
  },
  createOnce(context) {
    return {
      Property(node) {
        if (!RACHUNEK.test(context.filename) || node.key.type !== 'Identifier' || node.key.name !== 'punkt') return;

        for (const punkt of poczatki(node.value as ESTree.Expression)) if (!jestZnany(punkt)) context.report({ node, messageId: 'czyj', data: { punkt } });
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'punkt z normy, której program nie zna', plik: 'pakiety/silnik/src/sgn/nowy.ts', tresc: "export const krok = { symbol: 'M', punkt: 'Eurokod 9, 6.3.2' };\n" },
  { nazwa: 'nieznany punkt w jednej z gałęzi', plik: 'pakiety/klimat/src/nowy.ts', tresc: "export const krok = (a: boolean) => ({ symbol: 'M', punkt: a ? '6.3.2' : 'wzór z książki' });\n" },
];
