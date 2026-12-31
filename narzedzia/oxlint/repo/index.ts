import { defineRule, eslintCompatPlugin, type ESTree } from '@oxlint/plugins';

import { jestWierszemLicencji } from './licencja.ts';

const bezKomentarzy = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Kod nie ma komentarzy: powód stoi w nazwie, typie, danych, teście, regule lintu albo w docs/.',
    },
    messages: {
      komentarz: 'Usuń komentarz. Jego treść wyraź nazwą, typem, danymi, testem albo regułą lintu, a decyzję opisz w docs/.',
    },
  },
  createOnce(context) {
    return {
      Program() {
        for (const komentarz of context.sourceCode.getAllComments()) {
          if (komentarz.type !== 'Shebang' && !jestWierszemLicencji(komentarz.value)) {
            context.report({ loc: komentarz.loc, messageId: 'komentarz' });
          }
        }
      },
    };
  },
});

const FUNKCJE_VITESTA = new Set(['it', 'test', 'mierz', 'beforeAll', 'beforeEach', 'afterAll', 'afterEach']);

function nazwaFunkcji(wezel: ESTree.Expression | ESTree.Super): string {
  if (wezel.type === 'Identifier') {
    return wezel.name;
  }

  if (wezel.type === 'CallExpression') {
    return nazwaFunkcji(wezel.callee);
  }

  return wezel.type === 'MemberExpression' ? nazwaFunkcji(wezel.object) : '';
}

function podajeLimit(argument: ESTree.Argument, pozycja: number): boolean {
  if (argument.type === 'Literal') {
    return pozycja > 0 && Number.isFinite(argument.value);
  }

  return (
    argument.type === 'ObjectExpression' &&
    argument.properties.some((pole) => pole.type === 'Property' && pole.key.type === 'Identifier' && pole.key.name === 'timeout')
  );
}

const jedenLimitCzasu = defineRule({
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

const PACZKA_AXE = /^(?:@axe-core\/|axe-core(?:\/|$))/u;

const WSPOLNY_AXE = '/aplikacja/web/e2e/axe.ts';

const jedenAxe = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Dostępność sprawdza jeden pomocnik, więc znany wyjątek jest opisany raz i żaden test nie pada na nim sam.',
    },
    messages: {
      axe: 'Drugi axe. Wywołaj bezUwag z aplikacja/web/e2e/axe.ts: czeka na koniec animacji i zna strażników fokusu z Base UI.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return !context.filename.endsWith(WSPOLNY_AXE);
      },
      ImportDeclaration(wezel) {
        if (PACZKA_AXE.test(wezel.source.value)) {
          context.report({ node: wezel, messageId: 'axe' });
        }
      },
      ImportExpression(wezel) {
        if (wezel.source.type === 'Literal' && PACZKA_AXE.test(String(wezel.source.value))) {
          context.report({ node: wezel, messageId: 'axe' });
        }
      },
    };
  },
});

export default eslintCompatPlugin({
  meta: { name: 'repo' },
  rules: {
    'bez-komentarzy': bezKomentarzy,
    'jeden-axe': jedenAxe,
    'jeden-limit-czasu': jedenLimitCzasu,
  },
});
