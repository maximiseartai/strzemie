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

const LICZY_UKLAD = 'policzUklad';

const POKAZUJE = 'ostrzezenia';

const SILNIK_UKLADOW = /^@strzemie\/uklady$|\/policz\.ts$/;

const ZRODLA = /\/src\//;

const ostrzezeniaRachunku = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Kto liczy układ, oddaje też ostrzeżenia rachunku, żeby żaden ekran nie pokazał wyniku bez alarmu.',
    },
    messages: {
      zgubione: 'Ten plik liczy układ i gubi ostrzeżenia. Oddaj je z wynikiem przez ostrzezenia(...), a gdy pokaże je inny rachunek, użyj policzBezOstrzezen.',
    },
  },
  createOnce(context) {
    let importy: ESTree.ImportDeclarationSpecifier[] = [];
    let oddaje = false;

    return {
      Program() {
        importy = [];
        oddaje = false;
      },
      ImportDeclaration({ source, specifiers }) {
        if (!SILNIK_UKLADOW.test(source.value) || !ZRODLA.test(context.filename)) return;

        importy.push(...specifiers.filter((s) => s.type === 'ImportSpecifier' && s.imported.type === 'Identifier' && s.imported.name === LICZY_UKLAD));
      },
      CallExpression(wezel) {
        oddaje ||= wezel.callee.type === 'Identifier' && wezel.callee.name === POKAZUJE;
      },
      'Program:exit'() {
        if (oddaje) return;

        for (const node of importy) context.report({ node, messageId: 'zgubione' });
      },
    };
  },
});

const EKRAN = '/aplikacja/web/src/';

const WSPOLNA_KAMERA = `${EKRAN}kamera/`;

const KAMERA_BELKI = `${EKRAN}scena/Kamera.tsx`;

const JEDYNE_W_PROGRAMIE = new Set(['RuchKamery', 'RekaKamery']);

const jednaKamera = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Program ma jedną kamerę, więc żadnej konstrukcji nie da się zgubić. Granice, gesty i powroty stoją w aplikacja/web/src/kamera/.',
    },
    messages: {
      kolko: 'Druga kamera. Kółko obsługuje tylko RekaKamery.podlaczKolko w kamera/reka.ts.',
      sterowanie: 'Druga kamera. Gotowe sterowanie z three.js nie zna granic konstrukcji. Opisz ją dla kamera/rownolegla.ts.',
      ruch: 'Druga kamera. Obrazem rusza tylko prawo ruchu, przez funkcje z kamera/ekran.ts.',
      nowa: 'Druga kamera. Jedyną tworzy kamera/ekran.ts, a dla perspektywy belki scena/Kamera.tsx.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.filename.includes(EKRAN) && !context.filename.includes(WSPOLNA_KAMERA);
      },
      Literal(wezel) {
        if (wezel.value === 'wheel') {
          context.report({ node: wezel, messageId: 'kolko' });
        }
      },
      JSXIdentifier(wezel) {
        if (wezel.name.startsWith('onWheel')) {
          context.report({ node: wezel, messageId: 'kolko' });
        }
      },
      ImportDeclaration(wezel) {
        if (/^three\/.*controls/iu.test(wezel.source.value)) {
          context.report({ node: wezel, messageId: 'sterowanie' });
        }
      },
      MemberExpression(wezel) {
        if (nazwaFunkcji(wezel) === 'useKamera' && wezel.property.type === 'Identifier' && wezel.property.name === 'setState') {
          context.report({ node: wezel, messageId: 'ruch' });
        }
      },
      NewExpression(wezel) {
        if (JEDYNE_W_PROGRAMIE.has(nazwaFunkcji(wezel.callee)) && !context.filename.endsWith(KAMERA_BELKI)) {
          context.report({ node: wezel, messageId: 'nowa' });
        }
      },
    };
  },
});

const ZASADA_ZERA = /\/(?:aplikacja\/web\/src\/przemieszczenia|pakiety\/metody\/src)\/(?!.*[dD]rgan)/;

const RESZTKA = 1e-3;

const jestModulem = (wezel: ESTree.Node): boolean =>
  wezel.type === 'CallExpression' && wezel.callee.type === 'MemberExpression' && wezel.callee.property.type === 'Identifier' && wezel.callee.property.name === 'abs';

function maProg(wezel: ESTree.Node): boolean {
  if (wezel.type === 'BinaryExpression') return maProg(wezel.left) || maProg(wezel.right);

  return wezel.type === 'Literal' && Number(wezel.value) > 0 && Number(wezel.value) < RESZTKA;
}

function porownujeZResztka(wezel: ESTree.Expression): boolean {
  if (wezel.type === 'LogicalExpression') return porownujeZResztka(wezel.left) || porownujeZResztka(wezel.right);

  if (wezel.type !== 'BinaryExpression') return false;

  return (jestModulem(wezel.left) && maProg(wezel.right)) || (jestModulem(wezel.right) && maProg(wezel.left));
}

const jestZerem = (wezel: ESTree.Expression): boolean => wezel.type === 'Literal' && (wezel.value === 0 || wezel.value === '0');

const jednoZero = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Co jest zerem, a co resztką obliczeń, mówi jedna zasada względem skali zadania, a nie próg wpisany na ekranie.',
    },
    messages: {
      prog: 'Własny próg zera. Użyj bezResztek(wartość, skala) z @strzemie/uklady, a skalę weź z zadania: skalaSil, skalaRuchu albo najwiekszyModul.',
    },
  },
  createOnce(context) {
    return {
      ConditionalExpression(node) {
        if (!ZASADA_ZERA.test(context.filename)) return;

        if ((jestZerem(node.consequent) || jestZerem(node.alternate)) && porownujeZResztka(node.test)) context.report({ node, messageId: 'prog' });
      },
    };
  },
});

const EKRANY_METOD = /\/aplikacja\/web\/src\/przemieszczenia\/(?!.*(?:[dD]rgan|[sS]tatecznos|[wW]plyw))/;

const LITERA_Z_UCZELNI = /(?<![A-Za-z])(?:EI|EJ|SKN|SGN|SSN)(?![A-Za-z])|(?<![A-Za-z])t_0|t₀/;

const symboleZeSlownika = defineRule({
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

export default eslintCompatPlugin({
  meta: { name: 'repo' },
  rules: {
    'bez-komentarzy': bezKomentarzy,
    'jedna-kamera': jednaKamera,
    'jeden-limit-czasu': jedenLimitCzasu,
    'ostrzezenia-rachunku': ostrzezeniaRachunku,
    'jedno-zero': jednoZero,
    'symbole-ze-slownika': symboleZeSlownika,
  },
});
