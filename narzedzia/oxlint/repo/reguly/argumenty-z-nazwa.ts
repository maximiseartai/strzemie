import { defineRule, type ESTree } from '@oxlint/plugins';

import { JADRA } from '../../../lint/jadra.ts';
import type { Przyklad } from '../przyklad.ts';

const NAJWYZEJ_POD_RZAD = 2;

const NAZWA_TYPU = new Map([
  ['TSNumberKeyword', 'liczby'],
  ['TSStringKeyword', 'napisy'],
  ['TSBooleanKeyword', 'wartości tak albo nie'],
]);

function typArgumentu(parametr: ESTree.ParamPattern): string | undefined {
  const wzor = parametr.type === 'AssignmentPattern' ? parametr.left : parametr;

  return wzor.type === 'Identifier' ? NAZWA_TYPU.get(wzor.typeAnnotation?.typeAnnotation.type ?? '') : undefined;
}

function najdluzszySzereg(parametry: readonly ESTree.ParamPattern[]): { readonly ile: number; readonly typ: string } {
  let naj = { ile: 0, typ: '' };
  let teraz = naj;

  for (const parametr of parametry) {
    const typ = typArgumentu(parametr) ?? '';
    teraz = { ile: typ === '' ? 0 : typ === teraz.typ ? teraz.ile + 1 : 1, typ };

    if (teraz.ile > naj.ile) naj = teraz;
  }

  return naj;
}

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Trzy liczby po kolei to zamiana, której nikt nie zobaczy: szerokość w miejscu wysokości daje wynik, tylko zły.',
    },
    messages: {
      nazwij: '{{ typ }} po kolei: {{ ile }}. Nic nie zatrzyma ich zamiany. Podaj jeden obiekt z nazwami pól.',
    },
  },
  createOnce(context) {
    const zbadaj = ({ params }: ESTree.ArrowFunctionExpression | ESTree.Function): void => {
      const { ile, typ } = najdluzszySzereg(params);
      const [pierwszy] = params;

      if (pierwszy !== undefined && ile > NAJWYZEJ_POD_RZAD) context.report({ node: pierwszy, messageId: 'nazwij', data: { typ, ile } });
    };

    return {
      before() {
        return !JADRA.some(({ plik }) => context.filename.endsWith(`/${plik}`));
      },
      ArrowFunctionExpression: zbadaj,
      FunctionDeclaration: zbadaj,
      FunctionExpression: zbadaj,
    };
  },
});

const PLIK = 'pakiety/silnik/src/sgn/nowy.ts';

export const zle: readonly Przyklad[] = [
  { nazwa: 'trzy liczby po kolei', plik: PLIK, tresc: 'export const pole = (b: number, h: number, d: number) => b * h + d;\n' },
  { nazwa: 'trzy napisy po kolei, ostatni domyślny', plik: PLIK, tresc: "export function opis(a: string, b: string, c = '', d: string = 'x') {\n  return a + b + c + d;\n}\n\nexport function pelny(a: string, b: string, c: string) {\n  return a + b + c;\n}\n" },
];

export const dobre: readonly Przyklad[] = [
  { nazwa: 'dwie liczby', plik: PLIK, tresc: 'export const pole = (b: number, h: number) => b * h;\n' },
  { nazwa: 'jeden obiekt z nazwami', plik: PLIK, tresc: 'export const pole = ({ b, h, d }: { readonly b: number; readonly h: number; readonly d: number }) => b * h + d;\n' },
  { nazwa: 'szereg przerwany innym typem', plik: PLIK, tresc: 'export const pole = (b: number, h: number, nazwa: string, d: number) => `${nazwa}${b * h + d}`;\n' },
];
