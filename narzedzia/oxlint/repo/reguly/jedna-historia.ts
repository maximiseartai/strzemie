import { defineRule } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const HISTORIA = `${EKRAN}stan/kroki.ts`;

const ZADANIA_Z_WLASNA_HISTORIA = `${EKRAN}przemieszczenia/`;

const POLA_HISTORII = new Set(['przeszlosc', 'przyszlosc', 'przedGestem']);

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Dokument ma jedną historię. Kroki, gest, Esc, Cofnij i Ponów układa tylko stan/kroki.ts, a otwarty element jest oknem na ten sam dokument.',
    },
    messages: {
      zapis: 'Druga historia obok dokumentu. Zmieniaj przez krokiW albo oknoNa ze stan/kroki.ts, wtedy Cofnij, Ponów i Esc działają tak samo wszędzie.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.filename.includes(EKRAN) && !context.filename.endsWith(HISTORIA) && !context.filename.includes(ZADANIA_Z_WLASNA_HISTORIA);
      },
      Property(wezel) {
        if (wezel.parent.type === 'ObjectExpression' && wezel.key.type === 'Identifier' && POLA_HISTORII.has(wezel.key.name)) {
          context.report({ node: wezel, messageId: 'zapis' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'druga historia: własny krok w magazynie', plik: 'aplikacja/web/src/stan/nowy.ts', tresc: "import { useTeczka } from './teczka.ts';\n\nuseTeczka.setState((s) => ({ przeszlosc: s.przeszlosc.slice(0, -1) }));\n" },
  { nazwa: 'druga historia: przywrócenie sprzed gestu z własnej kopii', plik: 'aplikacja/web/src/scena/nowa.ts', tresc: "import { useProjekt } from '../stan/projekt.ts';\n\nconst { przyszlosc } = useProjekt.getState();\n\nuseProjekt.setState({ przyszlosc });\n" },
];
