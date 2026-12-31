import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const MOWI_DO_AGENTA = /\/(?:pakiety\/narzedzia|aplikacja\/serwer|aplikacja\/web)\/src\/(?:agent\/)?/u;

const POZA_AGENTEM = /\/aplikacja\/(?:serwer|web)\/src\/(?!agent\/)/u;

const NIC_SIE_NIE_STALO = /\b(?:nic|niczego) (?:więcej |się )?nie (?:zrobiono|zmieniono|otwarto|usunięto|zapisano|policzono|zmieniło)/iu;

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Zdanie „Nic nie zrobiono” ma własny typ, bo wolno je powiedzieć agentowi tylko tam, gdzie kod wie, że nic się nie stało. Tworzy je nic`…`.',
    },
    messages: {
      bezTypu: 'Napisz to przez nic`…`. Jeżeli polecenie mogło już zadziałać, to zdanie jest nieprawdą: użyj nieWiadomo(…).',
    },
  },
  createOnce(context) {
    return {
      before() {
        return MOWI_DO_AGENTA.test(context.filename) && !POZA_AGENTEM.test(context.filename);
      },
      Literal(wezel) {
        if (NIC_SIE_NIE_STALO.test(String(wezel.value))) context.report({ node: wezel, messageId: 'bezTypu' });
      },
      TemplateLiteral(wezel) {
        const { parent } = wezel;
        const przezNic = parent.type === 'TaggedTemplateExpression' && parent.tag.type === 'Identifier' && parent.tag.name === 'nic';

        if (!przezNic && NIC_SIE_NIE_STALO.test(wezel.quasis.map((q) => q.value.raw).join(' '))) context.report({ node: wezel, messageId: 'bezTypu' });
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'nic bez dowodu: zwykłe zdanie', plik: 'aplikacja/serwer/src/agent/nowy.ts', tresc: 'export const a = zdanie`Okno milczy. Nic nie zrobiono.`;\n' },
  { nazwa: 'nic bez dowodu: napis', plik: 'pakiety/narzedzia/src/nowy.ts', tresc: "export const a = 'Niczego nie otwarto.';\n" },
];
