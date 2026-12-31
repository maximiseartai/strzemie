import { defineRule } from '@oxlint/plugins';

import { jestWierszemLicencji } from '../licencja.ts';
import type { Przyklad } from '../przyklad.ts';

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Kod nie ma komentarzy: powód stoi w nazwie, typie, danych, teście, regule lintu albo w docs/.',
    },
    messages: {
      komentarz: 'Usuń komentarz. Jego treść wyraź nazwą, typem, danymi, testem albo regułą lintu, a decyzję opisz w docs/.',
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
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'komentarz w wierszu', plik: 'pakiety/nowy.ts', tresc: '// powód\nexport const a = 1;\n' },
  { nazwa: 'opis JSDoc', plik: 'pakiety/nowy.ts', tresc: '/** opis */\nexport const a = 1;\n' },
  { nazwa: 'komentarz w JSX', plik: 'aplikacja/nowy.tsx', tresc: 'export const A = () => <p>{/* x */}</p>;\n' },
];
