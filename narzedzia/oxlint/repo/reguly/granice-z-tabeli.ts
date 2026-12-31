import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const POLA_DOKUMENTU = /\/aplikacja\/web\/src\/(?:dane|klimat|powierzchnia|slup|stal|stopa|strop|teczka|uklad)\//;

const POLE_LICZBOWE = /^(?:Pole|Liczba)/;

const GRANICE = new Set(['min', 'max']);

const jestLiczba = (wezel: ESTree.Expression): boolean => (wezel.type === 'UnaryExpression' ? jestLiczba(wezel.argument) : wezel.type === 'Literal' && Number.isFinite(wezel.value));

const wpisanaGranica = (atrybut: ESTree.JSXAttributeItem): boolean => atrybut.type === 'JSXAttribute' && atrybut.name.type === 'JSXIdentifier' && GRANICE.has(atrybut.name.name)
  && atrybut.value?.type === 'JSXExpressionContainer' && atrybut.value.expression.type !== 'JSXEmptyExpression' && jestLiczba(atrybut.value.expression);

const wpisaneWOpisie = (pole: ESTree.ObjectPropertyKind): boolean => pole.type === 'Property' && pole.key.type === 'Identifier' && GRANICE.has(pole.key.name) && jestLiczba(pole.value);

const OBIE = GRANICE.size;

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Granice pola dokumentu ma jedna tabela, z której czytają ekran, plik, link i agent. Granice wpisane na ekranie rozjeżdżają się ze schematem, a wtedy agent zapisze coś, czego ekran nie przyjmie.',
    },
    messages: {
      granice: 'Granice wpisane na ekranie. Weź je z tabeli: {...zGranic(\'nazwa\')} z @strzemie/silnik, a brakującą dopisz w silnik/src/dane/granice.ts.',
    },
  },
  createOnce(context) {
    return {
      JSXOpeningElement(node) {
        if (!POLA_DOKUMENTU.test(context.filename) || node.name.type !== 'JSXIdentifier' || !POLE_LICZBOWE.test(node.name.name)) return;

        if (node.attributes.filter(wpisanaGranica).length === OBIE) context.report({ node, messageId: 'granice' });
      },
      ObjectExpression(node) {
        if (!POLA_DOKUMENTU.test(context.filename) || !node.properties.some((p) => p.type === 'Property' && p.key.type === 'Identifier' && p.key.name === 'klucz')) return;

        if (node.properties.filter(wpisaneWOpisie).length === OBIE) context.report({ node, messageId: 'granice' });
      },
    };
  },
});

export const zle: readonly Przyklad[] = [
  { nazwa: 'granice wpisane w polu', plik: 'aplikacja/web/src/dane/nowe.tsx', tresc: 'export const P = () => <Pole nazwa="Kruszywo" min={4} max={63} />;\n' },
  { nazwa: 'granice wpisane w opisie pola', plik: 'aplikacja/web/src/slup/nowe.tsx', tresc: "export const OPIS = [{ klucz: 'gammaC', min: 1, max: 3 }];\n" },
  { nazwa: 'ujemna granica', plik: 'aplikacja/web/src/uklad/nowe.tsx', tresc: 'export const P = () => <PoleUkladu nazwa="Osiadanie" min={-200} max={200} />;\n' },
];

export const dobre: readonly Przyklad[] = [
  { nazwa: 'granice z tabeli', plik: 'aplikacja/web/src/dane/nowe.tsx', tresc: 'export const P = () => <Pole nazwa="Kruszywo" {...zGranic(\'kruszywo\')} />;\n' },
  { nazwa: 'miejsce na pręcie zależy od jego długości', plik: 'aplikacja/web/src/uklad/nowe.tsx', tresc: 'export const P = ({ L }: { L: number }) => <PoleUkladu nazwa="Od" min={0} max={L} />;\n' },
  { nazwa: 'poza dokumentem', plik: 'aplikacja/web/src/zadania/nowe.tsx', tresc: 'export const P = () => <Pole nazwa="Pytania" min={1} max={50} />;\n' },
];
