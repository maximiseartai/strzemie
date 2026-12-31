import { defineRule, eslintCompatPlugin } from '@oxlint/plugins';

import { jestWierszemLicencji } from './licencja.ts';

const bezKomentarzy = defineRule({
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

export default eslintCompatPlugin({
  meta: { name: 'repo' },
  rules: {
    'bez-komentarzy': bezKomentarzy,
  },
});
