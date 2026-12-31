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

const ZWIJANE_Z_BASE_UI = /^@base-ui\/react\/(?:collapsible|accordion)$/u;

const WSPOLNE_ZWIJANE = `${EKRAN}ui/Zwijane.tsx`;

const jednoZwijanie = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Zwijane części mają jeden komponent, bo tylko w nim nagłówek nie ucieka spod palca.',
    },
    messages: {
      drugie: 'Drugie zwijanie. Weź Zwijane albo ListaZwijanych z aplikacja/web/src/ui/Zwijane.tsx: układ zmienia się tam od razu, więc nagłówek stoi pod palcem.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return !context.filename.endsWith(WSPOLNE_ZWIJANE);
      },
      ImportDeclaration(wezel) {
        if (ZWIJANE_Z_BASE_UI.test(wezel.source.value)) {
          context.report({ node: wezel, messageId: 'drugie' });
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
    'jedno-zwijanie': jednoZwijanie,
    'jedna-kamera': jednaKamera,
    'jeden-limit-czasu': jedenLimitCzasu,
    'ostrzezenia-rachunku': ostrzezeniaRachunku,
  },
});
