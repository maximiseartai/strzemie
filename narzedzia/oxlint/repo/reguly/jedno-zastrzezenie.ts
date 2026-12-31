import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const WLASCICIEL = '/pakiety/edycja/src/zastrzezenia.ts';

const POKAZUJE_ODPOWIEDZ = /\/(?:aplikacja\/web|pakiety\/(?:edycja|narzedzia))\/src\//u;

const ZASTRZEZENIE = /program (?:\S+ ){0,2}nie sprawdza|liczona \S+,? bez rys/iu;

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'To, czego program nie sprawdza, mówi jednym zdaniem ekran, wydruk i agent. Zdania stoją w pakiety/edycja/src/zastrzezenia.ts.',
    },
    messages: {
      drugie: 'Drugie zastrzeżenie. Dopisz zdanie w pakiety/edycja/src/zastrzezenia.ts i weź je stamtąd, bo inaczej agent go nie powtórzy.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return POKAZUJE_ODPOWIEDZ.test(context.filename) && !context.filename.endsWith(WLASCICIEL);
      },
      Literal(wezel) {
        if (ZASTRZEZENIE.test(String(wezel.value))) {
          context.report({ node: wezel, messageId: 'drugie' });
        }
      },
      TemplateElement(wezel) {
        if (ZASTRZEZENIE.test(wezel.value.raw)) {
          context.report({ node: wezel, messageId: 'drugie' });
        }
      },
      JSXText(wezel) {
        if (ZASTRZEZENIE.test(wezel.value)) {
          context.report({ node: wezel, messageId: 'drugie' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'drugie zastrzeżenie: w napisie', plik: 'aplikacja/web/src/uklad/Nowy.tsx', tresc: "export const POD = 'Rys i przebicia program nie sprawdza.';\n" },
  { nazwa: 'drugie zastrzeżenie: w szablonie', plik: 'pakiety/narzedzia/src/nowy.ts', tresc: 'export const pod = (x: number) => `Rysy ${x}. Program jeszcze nie sprawdza pożaru.`;\n' },
  { nazwa: 'drugie zastrzeżenie: na ekranie', plik: 'aplikacja/web/src/uklad/Nowy.tsx', tresc: 'export const A = () => <p>Liczona sprężyście, bez rys w betonie.</p>;\n' },
];
