import { defineRule } from '@oxlint/plugins';

import { nazwaFunkcji } from '../wezly.ts';
import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const WSPOLNA_KAMERA = `${EKRAN}kamera/`;

const KAMERA_BELKI = `${EKRAN}scena/Kamera.tsx`;

const JEDYNE_W_PROGRAMIE = new Set(['RuchKamery', 'RekaKamery']);

export const regula = defineRule({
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

export const zle: readonly Przyklad[] = [
  { nazwa: 'druga kamera: kółko', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: "document.body.addEventListener('wheel', () => {}, { passive: false });\n" },
  { nazwa: 'druga kamera: kółko w React', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: 'export const A = () => <div onWheel={() => {}} />;\n' },
  { nazwa: 'druga kamera: sterowanie z three.js', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: "import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';\n\nexport const b = OrbitControls;\n" },
  { nazwa: 'druga kamera: ruch poza prawem', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: "import { useKamera } from '../kamera/ekran.ts';\n\nuseKamera.setState({ cx: 0 });\n" },
  { nazwa: 'druga kamera: własne prawo ruchu', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: "import { RuchKamery } from '../kamera/prawo.ts';\n\nexport const ruch = new RuchKamery();\n" },
];
