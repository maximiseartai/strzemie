import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const PLAYWRIGHT = /^(?:@playwright\/test|playwright|playwright-core)$/u;

const OTWIERA_PRZEGLADARKE = new Set(['chromium', 'webkit', 'firefox', '_electron']);

const ZAMEK = 'narzedzia/przegladarki/';

const POD_ZAMKIEM = [`/${ZAMEK}`, '/aplikacja/pulpit/e2e/'];

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Przeglądarki na Macu otwiera jeden proces naraz w całym systemie, bo większa ich liczba potrafi wylogować użytkownika.',
    },
    messages: {
      otwarcie: 'Przeglądarka poza zamkiem. Weź otworzChromium z narzedzia/przegladarki/otworz.ts.',
      konfiguracja: 'Testy poza zamkiem. Pierwszy w globalSetup musi być plik z narzedzia/przegladarki/.',
    },
  },
  createOnce(context) {
    return {
      ImportDeclaration(wezel) {
        if (!PLAYWRIGHT.test(wezel.source.value) || POD_ZAMKIEM.some((katalog) => context.filename.includes(katalog))) {
          return;
        }

        for (const nazwa of wezel.specifiers) {
          if (nazwa.type !== 'ImportSpecifier' || (nazwa.imported.type === 'Identifier' && OTWIERA_PRZEGLADARKE.has(nazwa.imported.name))) {
            context.report({ node: nazwa, messageId: 'otwarcie' });
          }
        }
      },
      ExportDefaultDeclaration(wezel) {
        if (/\/playwright(?:\.[\w-]+)?\.config\.ts$/u.test(context.filename) && !/globalSetup: \[\s*'(?:\.\.?\/)+narzedzia\/przegladarki\//u.test(context.sourceCode.getText(wezel))) {
          context.report({ node: wezel, messageId: 'konfiguracja' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'przeglądarka z boku', plik: 'narzedzia/nowe.ts', tresc: "import { chromium } from '@playwright/test';\n\nexport const okno = chromium.launch();\n" },
  { nazwa: 'przeglądarka z boku przez cały pakiet', plik: 'narzedzia/nowe.ts', tresc: "import * as przegladarki from 'playwright';\n\nexport const okno = przegladarki.webkit.launch();\n" },
  { nazwa: 'testy bez zamka', plik: 'aplikacja/pulpit/playwright.config.ts', tresc: "import { defineConfig } from '@playwright/test';\n\nexport default defineConfig({ globalSetup: './e2e/przygotuj.ts' });\n" },
];
