import { defineRule, type ESTree } from '@oxlint/plugins';

import { nazwaFunkcji } from '../wezly.ts';
import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const WSPOLNA_KOLEJKA = 'kolejkaWatku';

const WIELE_ODPOWIEDZI_ALBO_WATKOW = ['powierzchnia/wynik.ts', 'stan/liczydlo.ts', 'teczka/sprawdzanie.ts', 'zadania/useWarianty.ts', 'znajdz/praca.ts'].map((plik) => `${EKRAN}${plik}`);

function wewnatrzKolejki(wezel: ESTree.Node): boolean {
  for (let wyzej = wezel.parent; wyzej; wyzej = wyzej.parent) {
    if (wyzej.type === 'CallExpression' && nazwaFunkcji(wyzej.callee) === WSPOLNA_KOLEJKA) return true;
  }

  return false;
}

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Wynik z wątku wraca do tego, kto pytał. Własna obsługa z jednym słuchaczem gubi go, gdy pytają dwie części ekranu.',
    },
    messages: {
      watek: 'Wątek poza wspólną kolejką. Podaj go do kolejkaWatku z stan/kolejka-watku.ts, a wynik czytaj przez useWynikZWatku.',
    },
  },
  createOnce(context) {
    const watki = new Set<string>();

    return {
      before() {
        watki.clear();
        watki.add('Worker');

        return context.filename.includes(EKRAN) && !WIELE_ODPOWIEDZI_ALBO_WATKOW.some((plik) => context.filename.endsWith(plik));
      },
      ImportDeclaration(wezel) {
        if (!wezel.source.value.includes('?worker')) return;

        for (const { local } of wezel.specifiers) watki.add(local.name);
      },
      NewExpression(wezel) {
        if (watki.has(nazwaFunkcji(wezel.callee)) && !wewnatrzKolejki(wezel)) {
          context.report({ node: wezel, messageId: 'watek' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'wątek poza wspólną kolejką', plik: 'aplikacja/web/src/roznica/useLicz.ts', tresc: "export const watek = new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' });\n" },
  { nazwa: 'wątek z pliku widoku poza wspólną kolejką', plik: 'aplikacja/web/src/stopa/dobor.ts', tresc: "import Szukacz from './dobor.worker.ts?worker&inline';\n\nexport const watek = new Szukacz();\n" },
];
