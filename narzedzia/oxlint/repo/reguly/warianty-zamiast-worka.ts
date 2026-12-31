import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const NAJWYZEJ_OPCJONALNYCH = 2;

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Typ z workiem pól opcjonalnych dopuszcza stany, które nie istnieją. Warianty z polem rodzaju mówią, co występuje razem.',
    },
    messages: {
      worek: 'Pól opcjonalnych: {{ ile }}. Rozdziel typ na warianty z polem rodzaju, żeby było widać, które pola występują razem.',
    },
  },
  createOnce(context) {
    const zbadaj = (node: ESTree.Node, pola: readonly ESTree.TSSignature[]): void => {
      const ile = pola.filter((pole) => pole.type === 'TSPropertySignature' && pole.optional).length;

      if (ile > NAJWYZEJ_OPCJONALNYCH) context.report({ node, messageId: 'worek', data: { ile } });
    };

    return {
      TSInterfaceDeclaration({ id, body }) {
        zbadaj(id, body.body);
      },
      TSTypeLiteral(node) {
        zbadaj(node, node.members);
      },
    };
  },
});

const PLIK = 'pakiety/uklady/src/nowy.ts';

export const zle: readonly Przyklad[] = [
  { nazwa: 'interfejs z workiem pól', plik: PLIK, tresc: 'export interface Obciazenie {\n  readonly q?: number;\n  readonly P?: number;\n  readonly M?: number;\n}\n' },
  { nazwa: 'typ z workiem pól', plik: PLIK, tresc: 'export type Obciazenie = { readonly q?: number; readonly P?: number; readonly M?: number };\n' },
];

export const dobre: readonly Przyklad[] = [
  { nazwa: 'warianty z polem rodzaju', plik: PLIK, tresc: "export type Obciazenie = { readonly rodzaj: 'liniowe'; readonly q: number } | { readonly rodzaj: 'sila'; readonly P: number; readonly nazwa?: string };\n" },
];
