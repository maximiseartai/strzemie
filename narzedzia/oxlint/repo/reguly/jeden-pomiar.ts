import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const WSPOLNY_POMIAR = `${EKRAN}ui/rozmiar.ts`;

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Rozmiar elementu mierzy jeden hak: od razu po wstawieniu, potem po każdej zmianie, a ukryty element zostaje przy ostatnim prawdziwym rozmiarze.',
    },
    messages: {
      pomiar: 'Drugi pomiar rozmiaru. Weź useRozmiar albo useRozmiarTresci z ui/rozmiar.ts, a dla kilku elementów naraz mierzTerazIPoZmianie.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.filename.includes(EKRAN) && !context.filename.endsWith(WSPOLNY_POMIAR);
      },
      Identifier(wezel) {
        if (wezel.name === 'ResizeObserver') {
          context.report({ node: wezel, messageId: 'pomiar' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'drugi pomiar rozmiaru', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: 'const obserwator = new ResizeObserver(() => {});\nobserwator.observe(document.body);\n' },
  { nazwa: 'drugi pomiar rozmiaru przez okno', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: 'export const Pomiar = window.ResizeObserver;\n' },
];
