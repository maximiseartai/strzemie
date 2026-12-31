import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const WSPOLNY_GEST = `${EKRAN}ui/gest.ts`;

const MASZYNA_GESTU = `${EKRAN}gest/`;

const DOTYK = new Set(['touchstart', 'touchmove', 'touchend', 'touchcancel']);

const RUCH = new Set([
  'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'mousemove', 'onPointerMove', 'onPointerUp', 'onPointerCancel', 'onLostPointerCapture', 'onMouseMove',
  'setPointerCapture', 'releasePointerCapture',
]);

const WLASNA_REKA = new Set(['let', 'var']);

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Gest palca i rzecz w ręku mają jedno miejsce. Bez zatrzymanego touchmove Chrome zostawia rozpęd, który połyka następne stuknięcie, a rysunek, który sam pamięta, co trzyma, gubi pracę przy Esc, zgubionym wskaźniku i zmianie dokumentu.',
    },
    messages: {
      drugi: 'Drugi gest palca. Podłącz element przez gest albo gestWBok z aplikacja/web/src/ui/gest.ts, a ruch czytaj ze zdarzeń pointer.',
      reka: 'Rysunek sam pilnuje wskaźnika. Rzecz bierze do ręki useCiagniecie, Chwytany albo gestyRysunku, a miejsce pod wskaźnikiem podaje najechanie. Wszystkie są w aplikacja/web/src/gest/.',
    },
  },
  createOnce(context) {
    const pozaMaszyna = (): boolean => !context.filename.includes(MASZYNA_GESTU);

    return {
      before() {
        return context.filename.includes(EKRAN) && !context.filename.endsWith(WSPOLNY_GEST);
      },
      VariableDeclarator(wezel) {
        const { id, init, parent } = wezel;
        const zRefa = init?.type === 'CallExpression' && init.callee.type === 'Identifier' && init.callee.name === 'useRef';

        if (pozaMaszyna() && id.type === 'Identifier' && id.name === 'wReku' && (zRefa || (parent.type === 'VariableDeclaration' && WLASNA_REKA.has(parent.kind)))) {
          context.report({ node: wezel, messageId: 'reka' });
        }
      },
      Literal(wezel) {
        if (DOTYK.has(String(wezel.value))) {
          context.report({ node: wezel, messageId: 'drugi' });
        }

        if (pozaMaszyna() && RUCH.has(String(wezel.value)) && wezel.parent.type !== 'BinaryExpression') {
          context.report({ node: wezel, messageId: 'reka' });
        }
      },
      Identifier(wezel) {
        if (wezel.name === 'touchAction') {
          context.report({ node: wezel, messageId: 'drugi' });
        }

        if (pozaMaszyna() && RUCH.has(wezel.name)) {
          context.report({ node: wezel, messageId: 'reka' });
        }
      },
      JSXIdentifier(wezel) {
        if (wezel.name.startsWith('onTouch')) {
          context.report({ node: wezel, messageId: 'drugi' });
        }

        if (pozaMaszyna() && RUCH.has(wezel.name)) {
          context.report({ node: wezel, messageId: 'reka' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'drugi gest palca: CSS', plik: 'aplikacja/web/src/uklad/nowy.module.css', tresc: '.a {\n  touch-action: none;\n}\n' },
  { nazwa: 'drugi gest palca: nasłuch', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: "document.body.addEventListener('touchmove', () => {}, { passive: false });\n" },
  { nazwa: 'drugi gest palca: React', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: 'export const A = () => <div onTouchStart={() => {}} />;\n' },
  { nazwa: 'drugi gest palca: styl w kodzie', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: "export const A = () => <div style={{ touchAction: 'none' }} />;\n" },
  { nazwa: 'rysunek sam trzyma rzecz: React', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: 'export const A = () => <div onPointerMove={() => {}} />;\n' },
  { nazwa: 'rysunek sam trzyma rzecz: nasłuch', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: "window.addEventListener('pointerup', () => {});\n" },
  { nazwa: 'rysunek sam trzyma rzecz: przechwycony wskaźnik', plik: 'aplikacja/web/src/uklad/Plotno.tsx', tresc: 'export const wez = (el: Element) => el.setPointerCapture(1);\n' },
  { nazwa: 'rysunek sam trzyma rzecz: własna zmienna', plik: 'aplikacja/web/src/uklad/gesty.ts', tresc: 'let wReku: string | null = null;\nexport const wez = (co: string) => { wReku = co; };\n' },
];
