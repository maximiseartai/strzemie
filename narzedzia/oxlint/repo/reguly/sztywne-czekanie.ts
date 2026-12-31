import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const TESTY_EKRANU = '/aplikacja/web/e2e/';

const JEDNO_MIEJSCE_NA_CZAS = '/aplikacja/web/e2e/zaplecze.ts';

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Stała liczba milisekund wystarcza na szybkim komputerze, a na wolnym test rusza za wcześnie. Test czeka na to, co ma być na ekranie, albo na klatki.',
    },
    messages: {
      czekanie: 'Sztywne czekanie. Na kamerę i obraz czekają naRysunku i obrazStoi, na dowolny odczyt ustoi, na brak zmian poKlatkach. Czas, który należy do gestu, to przerwaWGescie.',
      granica: 'Własna granica dla wolnej maszyny. Czas klatki to KLATKA z zaplecze.ts.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.filename.includes(TESTY_EKRANU) && !context.filename.endsWith(JEDNO_MIEJSCE_NA_CZAS);
      },
      MemberExpression({ property, object }) {
        if (property.type !== 'Identifier') return;

        if (property.name === 'waitForTimeout') {
          context.report({ node: property, messageId: 'czekanie' });
        } else if (property.name === 'CI' && object.type === 'MemberExpression' && object.property.type === 'Identifier' && object.property.name === 'env') {
          context.report({ node: property, messageId: 'granica' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'test czeka stałą liczbę milisekund', plik: 'aplikacja/web/e2e/nowy.test.ts', tresc: "import type { Page } from '@playwright/test';\n\nexport const poczekaj = (page: Page) => page.waitForTimeout(400);\n" },
  { nazwa: 'test ma własną granicę czasu dla wolnej maszyny', plik: 'aplikacja/web/e2e/nowy.test.ts', tresc: 'export const NAJDLUZEJ_MS = process.env.CI ? 100 : 16;\n' },
];
