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

const KOD_PROGRAMU = /(?:^|\/)(?:pakiety|aplikacja)\/[^/]+\/src\//u;

const JEDYNE_MIEJSCE_ZAPISU = /(?:^|\/)pakiety\/silnik\/src\/zapis\.ts$/u;

const METODY_ZAPISU = new Set(['toFixed', 'toPrecision', 'toExponential', 'toLocaleString']);

function zapisujeLiczbe({ callee, arguments: argumenty }: ESTree.CallExpression): boolean {
  if (callee.type !== 'MemberExpression' || callee.property.type !== 'Identifier') {
    return false;
  }

  const [co, naCo] = argumenty;

  return (
    METODY_ZAPISU.has(callee.property.name) ||
    (callee.property.name === 'replace' && co?.type === 'Literal' && co.value === '.' && naCo?.type === 'Literal' && (naCo.value === ',' || naCo.value === '{,}'))
  );
}

const jedenZapisLiczb = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Liczba zamienia się na tekst w jednym miejscu, więc wszędzie ma to samo zaokrąglenie, a zero nigdy nie ma minusa.',
    },
    messages: {
      zapis: 'Zapisz liczbę funkcją z @strzemie/silnik/zapis: pl i zapis na ekran, tex do wzoru, zKropka do rysunku i klucza, doMiejsc do liczby.',
    },
  },
  createOnce(context) {
    return {
      before() {
        const plik = context.filename.replaceAll('\\', '/');

        return KOD_PROGRAMU.test(plik) && !JEDYNE_MIEJSCE_ZAPISU.test(plik);
      },
      CallExpression(wezel) {
        if (zapisujeLiczbe(wezel)) {
          context.report({ node: wezel, messageId: 'zapis' });
        }
      },
      MemberExpression(wezel) {
        if (wezel.object.type === 'Identifier' && wezel.object.name === 'Intl' && wezel.property.type === 'Identifier' && wezel.property.name === 'NumberFormat') {
          context.report({ node: wezel, messageId: 'zapis' });
        }
      },
    };
  },
});

export default eslintCompatPlugin({
  meta: { name: 'repo' },
  rules: {
    'bez-komentarzy': bezKomentarzy,
    'jeden-limit-czasu': jedenLimitCzasu,
    'jeden-zapis-liczb': jedenZapisLiczb,
  },
});
