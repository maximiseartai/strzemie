import { defineRule } from '@oxlint/plugins';

import { jestWierszemLicencji } from '../licencja.ts';
import type { Przyklad } from '../przyklad.ts';

const WYGLADA_JAK_KOMENTARZ = /^\s*(?:\/\/|\/\*)/m;

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Kod nie ma komentarzy: powód stoi w nazwie, typie, danych, teście, regule lintu albo w docs/.',
    },
    messages: {
      komentarz: 'Usuń komentarz. Jego treść wyraź nazwą, typem, danymi, testem albo regułą lintu, a decyzję opisz w docs/.',
      napis: 'To nie jest komentarz, tylko napis, który zobaczy użytkownik. Usuń go.',
    },
  },
  createOnce(context) {
    return {
      Program() {
        for (const komentarz of context.sourceCode.getAllComments()) {
          if (komentarz.type !== 'Shebang' && !jestWierszemLicencji(komentarz.value)) {
            context.report({ loc: komentarz.loc, messageId: 'komentarz' });
          }
        }
      },
      JSXText(node) {
        if (WYGLADA_JAK_KOMENTARZ.test(node.value)) context.report({ node, messageId: 'napis' });
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'komentarz w wierszu', plik: 'pakiety/nowy.ts', tresc: '// powód\nexport const a = 1;\n' },
  { nazwa: 'opis JSDoc', plik: 'pakiety/nowy.ts', tresc: '/** opis */\nexport const a = 1;\n' },
  { nazwa: 'komentarz w JSX', plik: 'aplikacja/nowy.tsx', tresc: 'export const A = () => <p>{/* x */}</p>;\n' },
  { nazwa: 'komentarz, który stał się napisem na ekranie', plik: 'aplikacja/nowy.tsx', tresc: 'export const A = () => <p>// uwaga</p>;\n' },
];
