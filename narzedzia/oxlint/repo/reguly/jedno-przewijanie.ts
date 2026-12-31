import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const WSPOLNE_PRZEWIJANIE = `${EKRAN}ui/przewin.ts`;

const PRZEWIJA = new Set(['scrollIntoView', 'scrollTo', 'scrollBy']);

const nazwaPola = (wezel: ESTree.Node): string => (wezel.type === 'MemberExpression' && wezel.property.type === 'Identifier' ? wezel.property.name : '');

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Przewijanie czeka, aż rozwinie się to, do czego prowadzi. Zlecone od razu zatrzymuje się na końcu listy, która jest jeszcze krótka.',
    },
    messages: {
      przewija: 'Przewijanie na własną rękę. Weź przewinPoRozwinieciu z ui/przewin.ts: czeka na rozwinięcie i ustępuje, gdy ktoś dotknie ekranu.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.filename.includes(EKRAN) && !context.filename.endsWith(WSPOLNE_PRZEWIJANIE);
      },
      CallExpression(wezel) {
        if (PRZEWIJA.has(nazwaPola(wezel.callee))) context.report({ node: wezel.callee, messageId: 'przewija' });
      },
      AssignmentExpression(wezel) {
        if (nazwaPola(wezel.left) === 'scrollTop') context.report({ node: wezel.left, messageId: 'przewija' });
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'przewijanie zaraz po rozwinięciu', plik: 'aplikacja/web/src/slup/Obliczenia.tsx', tresc: "export const pokaz = (e: Element) => e.scrollIntoView({ block: 'start' });\n" },
  { nazwa: 'przewijanie przez opcjonalne wywołanie', plik: 'aplikacja/web/src/slup/Obliczenia.tsx', tresc: "export const pokaz = (e: Element | null) => e?.scrollIntoView({ block: 'start' });\n" },
  { nazwa: 'przewijanie przez scrollTop', plik: 'aplikacja/web/src/slup/Obliczenia.tsx', tresc: 'export function pokaz(e: Element) {\n  e.scrollTop = 0;\n}\n' },
];
