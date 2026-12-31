import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const TESTY_EKRANU = /\/aplikacja\/[^/]+\/e2e\//;

const CZYTANIE_PO_CZEKANIU = '/aplikacja/web/e2e/lista.ts';

const NIE_CZEKAJA = new Set(['allTextContents', 'allInnerTexts', 'all', 'count', 'evaluateAll', 'isVisible', 'isHidden']);

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Playwright przy tych wywołaniach nie czeka, więc na wolnej maszynie test czyta pustą listę, zanim pokaże ją ekran.',
    },
    messages: {
      lista: '{{czego}} nie czeka na ekran. Weź teksty, ile, kazdy, odczytaj albo jestObok z aplikacja/web/e2e/lista.ts, a samą liczbę sprawdź przez toHaveCount.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return TESTY_EKRANU.test(context.filename) && !context.filename.endsWith(CZYTANIE_PO_CZEKANIU);
      },
      CallExpression(wezel) {
        const { callee } = wezel;

        if (callee.type !== 'MemberExpression' || callee.property.type !== 'Identifier' || !NIE_CZEKAJA.has(callee.property.name)) return;

        if (callee.object.type === 'Identifier' && callee.object.name === 'Promise') return;
        context.report({ node: callee.property, messageId: 'lista', data: { czego: callee.property.name } });
      },
    };
  },
});

export const zle: readonly Przyklad[] = [...NIE_CZEKAJA].map((wywolanie) => ({
  nazwa: `test czyta listę, zanim jest na ekranie: ${wywolanie}`,
  plik: 'aplikacja/web/e2e/nowy.test.ts',
  tresc: `import type { Locator } from '@playwright/test';\n\nexport const czytaj = (lista: Locator) => lista.${wywolanie}(${wywolanie === 'evaluateAll' ? '(e) => e.length' : ''});\n`,
}));
