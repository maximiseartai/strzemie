import { defineRule, type ESTree } from '@oxlint/plugins';

import { nazwaFunkcji } from '../wezly.ts';
import type { Przyklad } from '../przyklad.ts';

const FUNKCJE_VITESTA = new Set(['it', 'test', 'mierz', 'beforeAll', 'beforeEach', 'afterAll', 'afterEach']);

function podajeLimit(argument: ESTree.Argument, pozycja: number): boolean {
  if (argument.type === 'Literal') {
    return pozycja > 0 && Number.isFinite(argument.value);
  }

  return (
    argument.type === 'ObjectExpression' &&
    argument.properties.some((pole) => pole.type === 'Property' && pole.key.type === 'Identifier' && pole.key.name === 'timeout')
  );
}

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Limit czasu testu stoi w jednym miejscu, żeby test bez wpisu nie padał tylko dlatego, że komputer jest zajęty.',
    },
    messages: {
      limit: 'Usuń limit czasu z testu. Wspólny jest w narzedzia/vitest/ustawienia.ts, a za długi test podziel przez it.each.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(wezel) {
        if (FUNKCJE_VITESTA.has(nazwaFunkcji(wezel.callee)) && wezel.arguments.some(podajeLimit)) {
          context.report({ node: wezel.callee, messageId: 'limit' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'własny limit czasu testu', plik: 'pakiety/a/testy/nowy.test.ts', tresc: "import { it } from 'vitest';\n\nit.each([1, 2])('x %i', () => {}, 60_000);\n" },
  { nazwa: 'własny limit czasu w opcjach', plik: 'pakiety/a/testy/nowy.test.ts', tresc: "import { it } from 'vitest';\n\nit('x', { timeout: 60_000 }, () => {});\n" },
];
