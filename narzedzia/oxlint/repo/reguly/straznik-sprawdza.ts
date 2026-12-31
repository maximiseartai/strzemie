import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

type Wezel = ESTree.Node;

type Funkcja = ESTree.ArrowFunctionExpression | ESTree.Function;

const INNY_STRAZNIK = /^(?:jest|czy|ma)[A-Z]/u;

const POROWNANIA = new Set(['===', '!==', '==', '!=']);

const bezNawiasow = (wezel: Wezel): Wezel => (wezel.type === 'ParenthesizedExpression' || wezel.type === 'ChainExpression' || wezel.type === 'TSNonNullExpression' ? bezNawiasow(wezel.expression) : wezel);

function wychodziZ(wezel: Wezel, parametr: string): boolean {
  const w = bezNawiasow(wezel);

  if (w.type === 'Identifier') return w.name === parametr;

  if (w.type === 'UnaryExpression') return w.operator === 'typeof' && wychodziZ(w.argument, parametr);

  return w.type === 'MemberExpression' && (wychodziZ(w.object, parametr) || (w.computed && wychodziZ(w.property, parametr)));
}

const nazwaMetody = (wezel: Wezel): string => (wezel.type === 'MemberExpression' && wezel.property.type === 'Identifier' ? wezel.property.name : '');

function wywolanieSprawdza({ callee, arguments: argumenty }: ESTree.CallExpression, parametr: string): boolean {
  const pierwszy = argumenty[0];
  const metoda = nazwaMetody(callee);

  if (metoda === 'hasOwn') return argumenty[1] !== undefined && wychodziZ(argumenty[1], parametr);

  if (pierwszy === undefined || !wychodziZ(pierwszy, parametr)) return false;

  return ['includes', 'has', 'isArray'].includes(metoda) || (callee.type === 'Identifier' && INNY_STRAZNIK.test(callee.name));
}

function sprawdza(wezel: Wezel, parametr: string): boolean {
  const w = bezNawiasow(wezel);

  if (w.type === 'LogicalExpression') {
    const [lewa, prawa] = [sprawdza(w.left, parametr), sprawdza(w.right, parametr)];

    return w.operator === '&&' ? lewa || prawa : lewa && prawa;
  }

  if (w.type === 'UnaryExpression') return w.operator === '!' && sprawdza(w.argument, parametr);

  if (w.type === 'BinaryExpression') {
    if (POROWNANIA.has(w.operator) || w.operator === 'in') return wychodziZ(w.left, parametr) || wychodziZ(w.right, parametr);

    return w.operator === 'instanceof' && wychodziZ(w.left, parametr);
  }

  if (w.type === 'MemberExpression' && nazwaMetody(w) === 'success') {
    const odczyt = bezNawiasow(w.object);

    return odczyt.type === 'CallExpression' && nazwaMetody(odczyt.callee) === 'safeParse' && odczyt.arguments[0] !== undefined && wychodziZ(odczyt.arguments[0], parametr);
  }

  if (w.type !== 'CallExpression') return false;

  return wywolanieSprawdza(w, parametr) || (nazwaMetody(w.callee) === 'some' && w.arguments[0]?.type === 'ArrowFunctionExpression' && sprawdza(w.arguments[0].body, parametr));
}

const jestFalszem = (wezel: Wezel): boolean => wezel.type === 'Literal' && wezel.value === false;

function kazdyPowrotSprawdza(cialo: Wezel | null, parametr: string): boolean {
  if (cialo === null) return true;

  if (cialo.type !== 'BlockStatement') return sprawdza(cialo, parametr);
  const powroty = cialo.body.flatMap((krok) => (krok.type === 'ReturnStatement' ? [krok.argument] : krok.type === 'IfStatement' && krok.consequent.type === 'ReturnStatement' ? [krok.consequent.argument] : []));

  return powroty.some((powrot) => powrot !== null && !jestFalszem(powrot)) && powroty.every((powrot) => powrot !== null && (jestFalszem(powrot) || sprawdza(powrot, parametr)));
}

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Strażnik „x is T” jest obietnicą, w którą kompilator wierzy na słowo, więc w jego warunku musi stać sprawdzenie tej samej wartości.',
    },
    messages: {
      straznik: 'Strażnik obiecuje typ „{{ typ }}”, ale nie sprawdza „{{ parametr }}”. Porównaj pole rodzaju, użyj „in”, typeof, instanceof albo schemat.safeParse({{ parametr }}).success.',
      zapewnienie: '„asserts” obiecuje typ całej reszcie funkcji. Oddaj sprawdzoną wartość albo rzuć błąd tam, gdzie jej brakuje.',
    },
  },
  createOnce(context) {
    const zbadaj = (funkcja: Funkcja): void => {
      const obietnica = funkcja.returnType?.typeAnnotation;

      if (obietnica?.type !== 'TSTypePredicate') return;

      if (obietnica.asserts) {
        context.report({ node: obietnica, messageId: 'zapewnienie' });

        return;
      }

      const parametr = context.sourceCode.getText(obietnica.parameterName);

      if (!kazdyPowrotSprawdza(funkcja.body, parametr)) {
        context.report({ node: obietnica, messageId: 'straznik', data: { typ: obietnica.typeAnnotation ? context.sourceCode.getText(obietnica.typeAnnotation.typeAnnotation) : '', parametr } });
      }
    };

    return { ArrowFunctionExpression: zbadaj, FunctionDeclaration: zbadaj, FunctionExpression: zbadaj };
  },
});

const PLIK = 'pakiety/uklady/src/nowy.ts';

const strazn = (warunek: string): string => `interface Slup { readonly rodzaj: 'slup' }\n\ninterface Belka { readonly rodzaj: 'belka' }\n\nexport const jestSlupem = (e: Slup | Belka): e is Slup => ${warunek};\n`;

export const zle: readonly Przyklad[] = [
  { nazwa: 'strażnik, który zawsze mówi tak', plik: PLIK, tresc: strazn('true') },
  { nazwa: 'strażnik sprawdza coś innego', plik: PLIK, tresc: `let tryb = 'a';\n\nexport const ustaw = (t: string) => {\n  tryb = t;\n};\n\n${strazn("tryb === 'slup'")}` },
  { nazwa: 'jedna z możliwości niczego nie sprawdza', plik: PLIK, tresc: `const wszystko = Math.random() > 0.5;\n\n${strazn("e.rodzaj === 'slup' || wszystko")}` },
  { nazwa: 'strażnik wierzy innej funkcji', plik: PLIK, tresc: `const rodzajZ = (e: object) => JSON.stringify(e);\n\n${strazn("rodzajZ(e) === 'slup'")}` },
  { nazwa: 'zapewnienie zamiast sprawdzenia', plik: PLIK, tresc: 'export function wymagaj(x: string | null): asserts x is string {\n  if (x === null) throw new Error();\n}\n' },
];

export const dobre: readonly Przyklad[] = [
  { nazwa: 'pole rodzaju', plik: PLIK, tresc: strazn("e.rodzaj === 'slup'") },
  { nazwa: 'pole rodzaju i dodatkowy warunek', plik: PLIK, tresc: strazn("e.rodzaj === 'slup' && Object.keys(e).length > 0") },
  { nazwa: 'słownik rodzajów', plik: PLIK, tresc: `const PION = { slup: true, belka: false } as const;\n\n${strazn('PION[e.rodzaj] === true')}` },
  { nazwa: 'operator in', plik: PLIK, tresc: strazn("!('dlugosc' in e)") },
  { nazwa: 'schemat', plik: PLIK, tresc: "import { z } from 'zod';\n\nconst zNazwa = z.string();\n\nexport const jestNazwa = (v: string | number): v is string => zNazwa.safeParse(v).success;\n" },
  { nazwa: 'klucz słownika', plik: PLIK, tresc: "const NAZWY = { a: 1 };\n\nexport const jestNazwa = (v: string): v is 'a' => Object.hasOwn(NAZWY, v);\n" },
];
