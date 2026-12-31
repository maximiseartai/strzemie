import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const MA_KOPIE_ROBOCZA_NA_ZAMKNIECIE_OKNA = `${EKRAN}api/zapis.ts`;

const ZAPISUJE = /^(?:zapisz|setItem$)/u;

function nazwa(wezel: ESTree.Node): string {
  if (wezel.type === 'Identifier') return wezel.name;

  return wezel.type === 'MemberExpression' && !wezel.computed && wezel.property.type === 'Identifier' ? wezel.property.name : '';
}

const jestZegarem = (wezel: ESTree.Node): wezel is ESTree.CallExpression => wezel.type === 'CallExpression' && nazwa(wezel.callee) === 'setTimeout';

function wZegarze(wezel: ESTree.Node): boolean {
  for (let wyzej = wezel.parent; wyzej; wyzej = wyzej.parent) {
    if (jestZegarem(wyzej)) return true;
  }

  return false;
}

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Zapis odłożony na koniec serii zmian kończy się także przy zamknięciu okna. Sam zegar gubi wtedy ostatnią zmianę.',
    },
    messages: {
      zegar: 'Zapis czeka na sam zegar i ginie, gdy ktoś zamknie okno. Weź zapisPoCiszy z stan/zapis-po-ciszy.ts.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.filename.includes(EKRAN) && !context.filename.endsWith(MA_KOPIE_ROBOCZA_NA_ZAMKNIECIE_OKNA);
      },
      CallExpression(wezel) {
        const [zadanie] = wezel.arguments;
        const podanaPoNazwie = jestZegarem(wezel) && zadanie !== undefined && ZAPISUJE.test(nazwa(zadanie));

        if (podanaPoNazwie || (ZAPISUJE.test(nazwa(wezel.callee)) && wZegarze(wezel))) {
          context.report({ node: wezel, messageId: 'zegar' });
        }
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'zapis w szufladzie na samym zegarze', plik: 'aplikacja/web/src/zadania/stan.ts', tresc: "export const zaplanuj = (): void => void setTimeout(() => void ukladane.zapisz('a', 1), 500);\n" },
  { nazwa: 'zapis w przeglądarce na samym zegarze', plik: 'aplikacja/web/src/klocki/stan.ts', tresc: "export const zaplanuj = (): void => void window.setTimeout(() => {\n  localStorage.setItem('a', '1');\n}, 300);\n" },
  { nazwa: 'zapis podany zegarowi po nazwie', plik: 'aplikacja/web/src/klocki/stan.ts', tresc: 'export const zaplanuj = (): void => void setTimeout(zapiszPrzekroj, 300);\n' },
];
