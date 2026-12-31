import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const JEDYNY_DRUK = `${EKRAN}druk/zlecenia.ts`;

const OKNA = new Set(['window', 'globalThis', 'self']);

const drukuje = ({ object, property }: ESTree.MemberExpression): boolean => object.type === 'Identifier' && OKNA.has(object.name) && property.type === 'Identifier' && property.name === 'print';

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Na papier idą tylko ułożone kartki, z wczytanymi krojami, a podgląd jest tą samą kartką co wydruk.',
    },
    messages: {
      druk: 'Drukuj przez PrzyciskDruku albo drukuj() z druk/zlecenia.ts. Czekają, aż podział na kartki stoi i kroje są wczytane, a zlecenie, które nie wyjdzie, mówi o tym.',
      zoom: 'Zmniejsz kartkę przez PodgladDruku. CSS zoom układa tekst od nowa, więc podgląd ma inne wysokości niż pomiar i wydruk.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.filename.includes(EKRAN) && !context.filename.endsWith(JEDYNY_DRUK);
      },
      MemberExpression(wezel) {
        if (drukuje(wezel)) {
          context.report({ node: wezel, messageId: 'druk' });
        }
      },
      Property(wezel) {

        if (wezel.key.type === 'Identifier' && wezel.key.name === 'zoom' && wezel.parent.parent?.type === 'JSXExpressionContainer') {
          context.report({ node: wezel, messageId: 'zoom' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'druk bez czekania na kartki', plik: 'aplikacja/web/src/opis/Okno.tsx', tresc: 'export const drukuj = () => window.print();\n' },
  { nazwa: 'kartka zmniejszona przez zoom', plik: 'aplikacja/web/src/opis/Okno.tsx', tresc: 'export const A = ({ skala }: { skala: number }) => <div style={{ zoom: skala }} />;\n' },
];
