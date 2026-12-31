import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const PACZKA_AXE = /^(?:@axe-core\/|axe-core(?:\/|$))/u;

const WSPOLNY_AXE = '/aplikacja/web/e2e/axe.ts';

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Dostępność sprawdza jeden pomocnik, więc znany wyjątek jest opisany raz i żaden test nie pada na nim sam.',
    },
    messages: {
      axe: 'Drugi axe. Wywołaj bezUwag z aplikacja/web/e2e/axe.ts: czeka na koniec animacji i zna strażników fokusu z Base UI.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return !context.filename.endsWith(WSPOLNY_AXE);
      },
      ImportDeclaration(wezel) {
        if (PACZKA_AXE.test(wezel.source.value)) {
          context.report({ node: wezel, messageId: 'axe' });
        }
      },
      ImportExpression(wezel) {
        if (wezel.source.type === 'Literal' && PACZKA_AXE.test(String(wezel.source.value))) {
          context.report({ node: wezel, messageId: 'axe' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'drugi axe', plik: 'aplikacja/web/e2e/nowy.test.ts', tresc: "import { AxeBuilder } from '@axe-core/playwright';\n\nexport const a = AxeBuilder;\n" },
  { nazwa: 'drugi axe wczytany w trakcie', plik: 'aplikacja/web/e2e/nowy.test.ts', tresc: "export const a = import('axe-core');\n" },
];
