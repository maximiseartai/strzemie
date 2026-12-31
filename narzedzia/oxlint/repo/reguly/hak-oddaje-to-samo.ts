import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const EKRAN = /\/aplikacja\/web\/src\//;

const HAK = /^use[A-Z]/;

const FUNKCJE = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

function nazwaFunkcji(wezel: ESTree.Node | null): string | null {
  if (wezel?.type === 'FunctionDeclaration') return wezel.id?.name ?? null;
  const { parent } = wezel ?? {};

  return parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier' ? parent.id.name : null;
}

function nowyPrzyKazdymOdswiezeniu(wartosc: ESTree.Node): boolean {
  switch (wartosc.type) {
    case 'ObjectExpression': return wartosc.properties.length > 0;
    case 'ArrayExpression': return wartosc.elements.length > 0;
    case 'LogicalExpression': return nowyPrzyKazdymOdswiezeniu(wartosc.right);
    case 'ConditionalExpression': return nowyPrzyKazdymOdswiezeniu(wartosc.consequent) || nowyPrzyKazdymOdswiezeniu(wartosc.alternate);
    default: return false;
  }
}

const nowePola = (wynik: ESTree.Node | null): ESTree.Node[] => (wynik?.type === 'ObjectExpression' ? wynik.properties.flatMap((p) => (p.type === 'Property' && nowyPrzyKazdymOdswiezeniu(p.value) ? [p] : [])) : []);

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Hak, który przy każdym odświeżeniu oddaje nowy obiekt, wprawia w nieskończoną pętlę każdy pomiar i useMemo, które od niego zależą.',
    },
    messages: {
      nowy: 'Ten hak oddaje tu przy każdym odświeżeniu nowy obiekt, więc podział na kartki albo useMemo, które od niego zależą, liczą się bez końca. Owiń go w useMemo.',
    },
  },
  createOnce(context) {
    const zglos = (funkcja: ESTree.Node | null, wynik: ESTree.Node | null): void => {
      if (!HAK.test(nazwaFunkcji(funkcja) ?? '')) return;

      for (const pole of nowePola(wynik)) context.report({ node: pole, messageId: 'nowy' });
    };

    return {
      before() {
        return EKRAN.test(context.filename.replaceAll('\\', '/'));
      },
      ReturnStatement(wezel) {
        let nad: ESTree.Node | null = wezel.parent;

        while (nad && !FUNKCJE.has(nad.type)) nad = nad.parent;
        zglos(nad, wezel.argument);
      },
      ArrowFunctionExpression(wezel) {
        zglos(wezel, wezel.body);
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'dane strony tytułowej złożone od nowa przy każdym odświeżeniu', plik: 'aplikacja/web/src/druk/tytulowa.ts', tresc: "export function useTytulowa(autor: string) {\n  return { dane: { autor }, data: '' };\n}\n" },
  { nazwa: 'nowy obiekt tylko wtedy, gdy nie ma wyniku', plik: 'aplikacja/web/src/klocki/Rdzen.tsx', tresc: 'export const useStan = (wynik: { min: number } | null) => ({ stan: wynik ?? { min: 0 } });\n' },
  { nazwa: 'lista złożona w haku', plik: 'aplikacja/web/src/scena/Zawartosc.tsx', tresc: "export function useAtrybuty(pret: Float32Array) {\n  return { atrybuty: [['aPret', 4, pret]] };\n}\n" },
];
