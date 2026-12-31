import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const ZASADA_ZERA = /\/(?:aplikacja\/web\/src\/przemieszczenia|pakiety\/metody\/src)\/(?!.*[dD]rgan)/;

const RESZTKA = 1e-3;

const jestModulem = (wezel: ESTree.Node): boolean =>
  wezel.type === 'CallExpression' && wezel.callee.type === 'MemberExpression' && wezel.callee.property.type === 'Identifier' && wezel.callee.property.name === 'abs';

function maProg(wezel: ESTree.Node): boolean {
  if (wezel.type === 'BinaryExpression') return maProg(wezel.left) || maProg(wezel.right);

  return wezel.type === 'Literal' && Number(wezel.value) > 0 && Number(wezel.value) < RESZTKA;
}

function porownujeZResztka(wezel: ESTree.Expression): boolean {
  if (wezel.type === 'LogicalExpression') return porownujeZResztka(wezel.left) || porownujeZResztka(wezel.right);

  if (wezel.type !== 'BinaryExpression') return false;

  return (jestModulem(wezel.left) && maProg(wezel.right)) || (jestModulem(wezel.right) && maProg(wezel.left));
}

const jestZerem = (wezel: ESTree.Expression): boolean => wezel.type === 'Literal' && (wezel.value === 0 || wezel.value === '0');

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Co jest zerem, a co resztką obliczeń, mówi jedna zasada względem skali zadania, a nie próg wpisany na ekranie.',
    },
    messages: {
      prog: 'Własny próg zera. Użyj bezResztek(wartość, skala) z @strzemie/uklady, a skalę weź z zadania: skalaSil, skalaRuchu albo najwiekszyModul.',
    },
  },
  createOnce(context) {
    return {
      ConditionalExpression(node) {
        if (!ZASADA_ZERA.test(context.filename)) return;

        if ((jestZerem(node.consequent) || jestZerem(node.alternate)) && porownujeZResztka(node.test)) context.report({ node, messageId: 'prog' });
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'własny próg zera na ekranie metody', plik: 'aplikacja/web/src/przemieszczenia/nowy.ts', tresc: 'export const naEkran = (v: number, naj: number) => (Math.abs(v) < 1e-9 * naj ? 0 : v);\n' },
];
