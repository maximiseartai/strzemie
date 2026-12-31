import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const LICZY_UKLAD: ReadonlySet<string> = new Set(['policzUklad', 'policzKonstrukcje']);

const POKAZUJE = 'ostrzezenia';

const SILNIK_UKLADOW = /^@strzemie\/uklady$|\/policz\.ts$/;

const ZRODLA = /\/src\//;

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Kto liczy układ, oddaje też ostrzeżenia rachunku, żeby żaden ekran nie pokazał wyniku bez alarmu.',
    },
    messages: {
      zgubione: 'Ten plik liczy układ i gubi ostrzeżenia. Oddaj je z wynikiem przez ostrzezenia(...), a gdy pokaże je inny rachunek, użyj policzBezOstrzezen albo policzKonstrukcjeBezOstrzezen.',
    },
  },
  createOnce(context) {
    let importy: ESTree.ImportDeclarationSpecifier[] = [];
    let oddaje = false;

    return {
      Program() {
        importy = [];
        oddaje = false;
      },
      ImportDeclaration({ source, specifiers }) {
        if (!SILNIK_UKLADOW.test(source.value) || !ZRODLA.test(context.filename)) return;

        importy.push(...specifiers.filter((s) => s.type === 'ImportSpecifier' && s.imported.type === 'Identifier' && LICZY_UKLAD.has(s.imported.name)));
      },
      CallExpression(wezel) {
        oddaje ||= wezel.callee.type === 'Identifier' && wezel.callee.name === POKAZUJE;
      },
      'Program:exit'() {
        if (oddaje) return;

        for (const node of importy) context.report({ node, messageId: 'zgubione' });
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'ekran, który gubi ostrzeżenia rachunku', plik: 'aplikacja/web/src/nowy.ts', tresc: "import { policzUklad, type Uklad } from '@strzemie/uklady';\n\nexport const stoi = (u: Uklad) => policzUklad(u).ok;\n" },
  { nazwa: 'ekran, który gubi ostrzeżenia konstrukcji z elementami', plik: 'aplikacja/web/src/nowy.ts', tresc: "import { policzKonstrukcje, type Uklad } from '@strzemie/uklady';\n\nexport const stoi = (u: Uklad) => policzKonstrukcje(u).ok;\n" },
];
