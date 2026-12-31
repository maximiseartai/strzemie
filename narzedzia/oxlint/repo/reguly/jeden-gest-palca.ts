import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const WSPOLNY_GEST = `${EKRAN}ui/gest.ts`;

const DOTYK = new Set(['touchstart', 'touchmove', 'touchend', 'touchcancel']);

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Gest palca ma jedno miejsce, bo bez zatrzymanego touchmove Chrome zostawia rozpęd, który połyka następne stuknięcie.',
    },
    messages: {
      drugi: 'Drugi gest palca. Podłącz element przez gest albo gestWBok z aplikacja/web/src/ui/gest.ts, a ruch czytaj ze zdarzeń pointer.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.filename.includes(EKRAN) && !context.filename.endsWith(WSPOLNY_GEST);
      },
      Literal(wezel) {
        if (DOTYK.has(String(wezel.value))) {
          context.report({ node: wezel, messageId: 'drugi' });
        }
      },
      Identifier(wezel) {
        if (wezel.name === 'touchAction') {
          context.report({ node: wezel, messageId: 'drugi' });
        }
      },
      JSXIdentifier(wezel) {
        if (wezel.name.startsWith('onTouch')) {
          context.report({ node: wezel, messageId: 'drugi' });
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
];
