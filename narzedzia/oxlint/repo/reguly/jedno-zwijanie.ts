import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const ZWIJANE_Z_BASE_UI = /^@base-ui\/react\/(?:collapsible|accordion)$/u;

const WSPOLNE_ZWIJANE = '/aplikacja/web/src/ui/Zwijane.tsx';

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Zwijane części mają jeden komponent, bo tylko w nim nagłówek nie ucieka spod palca.',
    },
    messages: {
      drugie: 'Drugie zwijanie. Weź Zwijane albo ListaZwijanych z aplikacja/web/src/ui/Zwijane.tsx: układ zmienia się tam od razu, więc nagłówek stoi pod palcem.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return !context.filename.endsWith(WSPOLNE_ZWIJANE);
      },
      ImportDeclaration(wezel) {
        if (ZWIJANE_Z_BASE_UI.test(wezel.source.value)) {
          context.report({ node: wezel, messageId: 'drugie' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'drugie zwijanie: część', plik: 'aplikacja/web/src/uklad/Pola.tsx', tresc: "import { Collapsible } from '@base-ui/react/collapsible';\n\nexport const a = Collapsible;\n" },
  { nazwa: 'drugie zwijanie: lista', plik: 'aplikacja/web/src/uklad/Pola.tsx', tresc: "import { Accordion } from '@base-ui/react/accordion';\n\nexport const a = Accordion;\n" },
];
