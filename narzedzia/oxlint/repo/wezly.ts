import type { ESTree } from '@oxlint/plugins';

export function nazwaFunkcji(wezel: ESTree.Expression | ESTree.Super): string {
  if (wezel.type === 'Identifier') {
    return wezel.name;
  }

  if (wezel.type === 'CallExpression') {
    return nazwaFunkcji(wezel.callee);
  }

  return wezel.type === 'MemberExpression' ? nazwaFunkcji(wezel.object) : '';
}
