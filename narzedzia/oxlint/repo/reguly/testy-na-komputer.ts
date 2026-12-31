import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const TESTY_W_PRZEGLADARCE = /\/e2e\/|\/playwright\.config\.ts$|\/narzedzia\/(?!oxlint\/)/u;

const EKRAN_DOTYKOWY = new Set(['isMobile', 'hasTouch', 'touchscreen', 'devices']);

const DOTYK_PRZEZ_PRZEGLADARKE = /pointer:\s*coarse|dispatchTouchEvent/u;

const NAJWEZSZE_OKNO_PX = 600;

function maWymiarOkna(okno: ESTree.ObjectExpression, jaki: 'width' | 'height', pasuje: (px: number) => boolean): boolean {
  return okno.properties.some(
    (pole) => pole.type === 'Property' && pole.key.type === 'Identifier' && pole.key.name === jaki && pole.value.type === 'Literal' && pasuje(Number(pole.value.value)),
  );
}

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Strzemię jest programem na komputery, więc test, który czeka na telefon albo palec, zawsze się pomija i tylko zaśmieca.',
    },
    messages: {
      telefon: `Test na telefon albo palec. Strzemię działa na komputerze: użyj myszy i klawiatury, a wąskie okno sprawdź na 638 px, czyli na pół ekranu laptopa. Węższego niż ${NAJWEZSZE_OKNO_PX} px nie ma.`,
    },
  },
  createOnce(context) {
    return {
      before() {
        return TESTY_W_PRZEGLADARCE.test(context.filename);
      },
      Identifier(wezel) {
        if (EKRAN_DOTYKOWY.has(wezel.name)) {
          context.report({ node: wezel, messageId: 'telefon' });
        }
      },
      CallExpression(wezel) {
        if (wezel.callee.type === 'MemberExpression' && wezel.callee.property.type === 'Identifier' && wezel.callee.property.name === 'tap') {
          context.report({ node: wezel.callee.property, messageId: 'telefon' });
        }
      },
      Literal(wezel) {
        if (DOTYK_PRZEZ_PRZEGLADARKE.test(String(wezel.value))) {
          context.report({ node: wezel, messageId: 'telefon' });
        }
      },
      ObjectExpression(wezel) {
        if (wezel.properties.length === 2 && maWymiarOkna(wezel, 'width', (px) => px < NAJWEZSZE_OKNO_PX) && maWymiarOkna(wezel, 'height', (px) => px > 0)) {
          context.report({ node: wezel, messageId: 'telefon' });
        }
      },
    };
  },
});

const PLIK = 'aplikacja/web/e2e/nowy.test.ts';

export const zle: readonly Przyklad[] = [
  { nazwa: 'test pyta o telefon', plik: PLIK, tresc: "import { test } from './zaplecze.ts';\n\ntest('x', ({ isMobile }) => {\n  test.skip(isMobile);\n});\n" },
  { nazwa: 'ekran dotykowy w opcjach', plik: PLIK, tresc: "import { test } from './zaplecze.ts';\n\ntest.use({ hasTouch: true });\n" },
  { nazwa: 'dotknięcie ekranu', plik: PLIK, tresc: "import type { Page } from '@playwright/test';\n\nexport const a = (page: Page) => page.touchscreen.tap(1, 2);\n" },
  { nazwa: 'dotknięcie przycisku', plik: PLIK, tresc: "import type { Page } from '@playwright/test';\n\nexport const a = (page: Page) => page.getByRole('button').tap();\n" },
  { nazwa: 'gotowy telefon Playwrighta', plik: 'playwright.config.ts', tresc: "import { defineConfig, devices } from '@playwright/test';\n\nexport default defineConfig({ use: devices['iPhone 15'] });\n" },
  { nazwa: 'pytanie strony o palec', plik: PLIK, tresc: "export const a = () => matchMedia('(pointer: coarse)').matches;\n" },
  { nazwa: 'okno telefonu', plik: PLIK, tresc: 'export const OKNO = { width: 390, height: 844 };\n' },
];
