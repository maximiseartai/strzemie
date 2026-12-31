import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const EKRANY_METOD = /\/aplikacja\/web\/src\/przemieszczenia\/(?!.*(?:[dD]rgan|[sS]tatecznos|[wW]plyw))/;

const LITERA_Z_UCZELNI = /(?<![A-Za-z])(?:EI|EJ|SKN|SGN|SSN)(?![A-Za-z])|(?<![A-Za-z])t_0|t₀/;

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Każda uczelnia pisze sztywność, stopień i ogrzanie inną literą, więc ekran bierze je ze słownika symboli.',
    },
    messages: {
      naStale: 'Ta litera zależy od uczelni. Weź ją ze słownika: useSymbole() albo symbole(oznaczenia) z @strzemie/metody.',
    },
  },
  createOnce(context) {
    const sprawdz = (node: ESTree.Node, tekst: string): void => {
      if (EKRANY_METOD.test(context.filename) && LITERA_Z_UCZELNI.test(tekst)) context.report({ node, messageId: 'naStale' });
    };

    return {
      Literal(node) {
        sprawdz(node, String(node.value));
      },
      TemplateElement(node) {
        sprawdz(node, node.value.raw);
      },
      JSXText(node) {
        sprawdz(node, node.value);
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'litera z jednej uczelni wpisana na ekranie metody', plik: 'aplikacja/web/src/przemieszczenia/nowy.ts', tresc: 'export const wzor = (a: string) => `${a} : EI`;\n' },
];
