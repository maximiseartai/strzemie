import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const DOKUMENTY = /\/aplikacja\/web\/src\/(?:opis|notka)\//;

const GRANICA = '/notka/TekstNaKartce.tsx';

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Dokument czyta prowadzący, a nie użytkownik programu, więc rada „zwiększ wysokość” zostaje na ekranie.',
    },
    messages: {
      tekst: 'Na kartce użyj TekstNaKartce z notka/TekstNaKartce.tsx. Pomija rady dla użytkownika programu, a zostawia opis stanu.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return DOKUMENTY.test(context.filename) && !context.filename.endsWith(GRANICA);
      },
      ImportSpecifier(wezel) {
        const { parent, imported } = wezel;

        if (parent.type === 'ImportDeclaration' && parent.source.value.endsWith('obliczenia/Tekst.tsx') && imported.type === 'Identifier' && imported.name === 'Tekst') {
          context.report({ node: wezel, messageId: 'tekst' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'uwaga silnika na kartce razem z radą', plik: 'aplikacja/web/src/opis/pozycja.tsx', tresc: "import { Tekst } from '../obliczenia/Tekst.tsx';\n\nexport const Uwaga = ({ tresc }: { tresc: string }) => <Tekst>{tresc}</Tekst>;\n" },
];
