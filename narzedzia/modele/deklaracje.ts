import { parseSync, Visitor, type ESTree } from 'vite';

import type { Opis } from './opis.ts';

type Kawalek = Pick<ESTree.Span, 'start' | 'end'>;

type Podpis = ESTree.BindingPattern | ESTree.PropertyKey | ESTree.TSModuleDeclaration['id'];

export const PRZY_WCZYTANIU = 'kod przy wczytaniu pliku';

function zWzorca(podpis: ESTree.BindingPattern): string[] {
  switch (podpis.type) {
    case 'Identifier': return [podpis.name];
    case 'AssignmentPattern': return zWzorca(podpis.left);
    case 'ArrayPattern': return podpis.elements.flatMap((e) => (e === null ? [] : zWzorca(e.type === 'RestElement' ? e.argument : e)));
    case 'ObjectPattern': return podpis.properties.flatMap((p) => zWzorca(p.type === 'RestElement' ? p.argument : p.value));
    default: return podpis satisfies never;
  }
}

function dzialaPrzyWczytaniu({ type }: ESTree.Program['body'][number]): boolean {
  return !type.startsWith('Import') && !type.startsWith('Export') && !type.endsWith('Declaration') && type !== 'TSDeclareFunction';
}

export function czytajDeklaracje(plik: string, kod: string): ReadonlyMap<string, string> {
  const { program, errors: [blad] } = parseSync(plik, kod);

  if (blad) throw new Error(`${plik}: ${blad.message}`);
  const deklaracje = new Map<string, string>();
  const sciezka: string[] = [];
  const tekst = ({ start, end }: Kawalek): string => kod.slice(start, end);

  function dopisz(nazwa: string, tresc: string): void {
    const dotad = deklaracje.get(nazwa);
    deklaracje.set(nazwa, dotad === undefined ? tresc : `${dotad}\n${tresc}`);
  }

  function wejdz(nazwy: readonly string[], wezel: Kawalek): void {
    const instrukcja = sciezka.length === 0 ? program.body.find(({ start, end }) => start <= wezel.start && wezel.end <= end) : undefined;
    const gdzie = instrukcja && dzialaPrzyWczytaniu(instrukcja) ? [PRZY_WCZYTANIU] : sciezka;

    for (const nazwa of nazwy) dopisz([...gdzie, nazwa].join('.'), tekst(gdzie === sciezka && instrukcja ? instrukcja : wezel));
    sciezka.push(nazwy[0] ?? '');
  }

  const zKluczem = (w: Kawalek & { readonly key: Podpis }): void => wejdz([w.key.type === 'Identifier' || w.key.type === 'PrivateIdentifier' ? w.key.name : tekst(w.key)], w);
  const zNazwa = (w: Kawalek & { readonly id: Podpis | null }): void => wejdz([w.id === null ? 'default' : tekst(w.id)], w);
  const wyjdz = (): void => void sciezka.pop();

  for (const instrukcja of program.body.filter(dzialaPrzyWczytaniu)) dopisz(PRZY_WCZYTANIU, tekst(instrukcja));

  new Visitor({
    FunctionDeclaration: zNazwa, 'FunctionDeclaration:exit': wyjdz,
    TSDeclareFunction: zNazwa, 'TSDeclareFunction:exit': wyjdz,
    ClassDeclaration: zNazwa, 'ClassDeclaration:exit': wyjdz,
    TSInterfaceDeclaration: zNazwa, 'TSInterfaceDeclaration:exit': wyjdz,
    TSTypeAliasDeclaration: zNazwa, 'TSTypeAliasDeclaration:exit': wyjdz,
    TSEnumDeclaration: zNazwa, 'TSEnumDeclaration:exit': wyjdz,
    TSModuleDeclaration: zNazwa, 'TSModuleDeclaration:exit': wyjdz,
    VariableDeclarator: (w) => wejdz(zWzorca(w.id), w), 'VariableDeclarator:exit': wyjdz,
    MethodDefinition: zKluczem, 'MethodDefinition:exit': wyjdz,
    PropertyDefinition: zKluczem, 'PropertyDefinition:exit': wyjdz,
    AccessorProperty: zKluczem, 'AccessorProperty:exit': wyjdz,
    Property: zKluczem, 'Property:exit': wyjdz,
    ExportDefaultDeclaration(w) {
      if (w.declaration.type !== 'Identifier' && w.declaration.type !== 'FunctionDeclaration' && w.declaration.type !== 'ClassDeclaration') dopisz('default', tekst(w));
    },
  }).visit(program);

  return deklaracje;
}

type Wczytaj = (plik: string) => string | null;

const bezLamania = (tresc: string | undefined): string | undefined => tresc?.replaceAll(/\s+/gu, ' ');

export function zmienionyKod(kod: Opis['kod'], wtedy: Wczytaj, dzis: Wczytaj): string[] {
  return Object.entries(kod).flatMap(([plik, nazwy]) => {
    const [bylo, jest] = [wtedy(plik), dzis(plik)];

    if (jest === null) return [`${plik}: tego pliku już nie ma. Popraw tabelę kodu w opis.json i model.`];
    const obecne = czytajDeklaracje(plik, jest);
    const zniknely = nazwy.filter((nazwa) => !obecne.has(nazwa));

    if (zniknely.length > 0) return zniknely.map((nazwa) => `${plik}: nie ma już „${nazwa}”. Popraw tabelę kodu w opis.json i model.`);

    if (bylo === null) return [`${plik}: ten plik jest nowy, nie było go w potwierdzonym commicie. Przeczytaj go i potwierdź model.`];
    const dawne = czytajDeklaracje(plik, bylo);

    return [...nazwy, PRZY_WCZYTANIU].flatMap((nazwa) => (bezLamania(dawne.get(nazwa)) === bezLamania(obecne.get(nazwa)) ? [] : [`${plik}#${nazwa}`]));
  });
}
