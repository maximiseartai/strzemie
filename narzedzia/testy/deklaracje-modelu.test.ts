import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { czytajDeklaracje, PRZY_WCZYTANIU, zmienionyKod } from '../modele/deklaracje.ts';
import { wczytajModele } from '../modele/opis.ts';

const KATALOG = join(import.meta.dirname, '../..');

const PLIK = 'plik.tsx';

const zmiany = (nazwy: [string, ...string[]], bylo: string, jest: string): string[] => zmienionyKod({ [PLIK]: nazwy }, () => bylo, () => jest).map((miejsce) => miejsce.slice(PLIK.length + 1));

describe('każdą formę zapisu widać, a zmiana u sąsiada jej nie dotyczy', () => {
  it.each([
    ['funkcja', 'licz', 'function licz() { return STARE; }'],
    ['generator', 'licz', 'export function* licz(): Generator<number> { yield STARE; }'],
    ['generator, który czeka', 'licz', 'export async function* licz() { yield STARE; }'],
    ['stała ze strzałką', 'licz', 'export const licz = (): number => STARE;'],
    ['druga stała w jednym wierszu', 'licz', 'const a = 1, licz = STARE;'],
    ['nazwa wyjęta z obiektu', 'licz', 'export const { policz: licz } = zbuduj(STARE);'],
    ['nazwa wyjęta z listy', 'licz', 'const [, licz = 1] = STARE;'],
    ['strzałka w obiekcie', 'zasady', 'export const zasady = { licz: () => STARE } as const;'],
    ['sama strzałka w obiekcie', 'zasady.licz', 'export const zasady = { licz: () => STARE } as const;'],
    ['klasa', 'Kolejka', 'export class Kolejka { licz() { return STARE; } }'],
    ['metoda klasy', 'Kolejka.licz', 'export class Kolejka { licz() { return STARE; } }'],
    ['metoda klasy będąca generatorem', 'Kolejka.licz', 'class Kolejka { static async *licz() { yield STARE; } }'],
    ['pole prywatne', 'Kolejka.licz', 'class Kolejka { #licz = STARE; }'],
    ['funkcja w funkcji', 'kolejka.licz', 'function kolejka() { function licz() { return STARE; } return licz; }'],
    ['domyślna z nazwą', 'Ekran', 'export default function Ekran() { return STARE; }'],
    ['domyślna bez nazwy', 'default', 'export default function () { return STARE; }'],
    ['domyślna strzałka', 'default', 'export default () => STARE;'],
    ['druga wersja podpisu', 'licz', 'function licz(a: string): void;\nfunction licz(a: STARE): void;\nfunction licz(a: unknown) { return a; }'],
    ['typ o tej samej nazwie co stała', 'licz', 'const licz = 1;\ntype licz = STARE;'],
    ['tekst z początkiem deklaracji w środku', 'licz', 'const licz = `\nconst inne = 1;\n// koniec\n${STARE}`;'],
  ])('%s', (_, nazwa, kod) => {
    const obok = (sasiad: number): string => `const przed = ${sasiad};\n${kod}\nfunction* po() { yield ${sasiad}; }\n`;

    expect(zmiany([nazwa], obok(1), obok(1).replace('STARE', 'NOWE'))).toEqual([nazwa]);
    expect(zmiany([nazwa], obok(1), obok(2))).toEqual([]);
  });
});

describe('kod, który działa sam przy wczytaniu pliku, jest pilnowany bez wpisywania', () => {
  const kod = 'const stan = zbuduj();\nstan.subscribe(() => odwolaj());\nif (stan.gotowy) rozgrzej();\n';

  it.each([
    ['zmiana', kod.replace('odwolaj', 'policz')],
    ['zmiana w warunku', kod.replace('rozgrzej', 'policz')],
    ['usunięcie', kod.replace('stan.subscribe(() => odwolaj());\n', '')],
    ['dopisanie', `${kod}stan.wyczysc();\n`],
  ])('%s', (_, jest) => {
    expect(zmiany(['stan'], kod, jest)).toEqual([PRZY_WCZYTANIU]);
  });
});

it('inne łamanie wierszy nie jest zmianą', () => {
  expect(zmiany(['licz'], 'const licz = (a: number) => a + 1;', 'const licz = (a: number) =>\n  a + 1;')).toEqual([]);
});

describe('plik, który pojawił się albo zniknął od potwierdzenia', () => {
  const kod = { [PLIK]: ['licz'] } satisfies Parameters<typeof zmienionyKod>[0];

  it('nowy plik jest nazwany nowym i każe potwierdzić model', () => {
    expect(zmienionyKod(kod, () => null, () => 'const licz = 1;')).toEqual([`${PLIK}: ten plik jest nowy, nie było go w potwierdzonym commicie. Przeczytaj go i potwierdź model.`]);
  });

  it('o pliku i o nazwie, których już nie ma, mówi zdanie, a nie błąd odczytu', () => {
    expect(zmienionyKod(kod, () => 'const licz = 1;', () => null)).toEqual([`${PLIK}: tego pliku już nie ma. Popraw tabelę kodu w opis.json i model.`]);
    expect(zmienionyKod(kod, () => 'const licz = 1;', () => 'const policz = 1;')).toEqual([`${PLIK}: nie ma już „licz”. Popraw tabelę kodu w opis.json i model.`]);
  });
});

const SLOWO = /(?<!<\/?[\p{L}\p{N}_$.]*|[\p{L}\p{N}_$])[\p{L}_$][\p{L}\p{N}_$]*/gu;

const SLOWA_JEZYKA = new Set('abstract as async await boolean break case catch class const continue default delete do else export extends false finally for from function get if import in infer instanceof interface is keyof let new null number of readonly return satisfies set static string switch this throw true try type typeof undefined unique unknown var void while yield'.split(' '));

const WYRAZENIE = /(?<=[=(,:!&|?[]\s*)\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\[])+\/[a-z]*/gu;

const bezWyrazen = (wiersz: string): string => wiersz.replaceAll(WYRAZENIE, (wyrazenie) => ' '.repeat(wyrazenie.length));

const slowaWiersza = (wiersz: string): RegExpExecArray[] => (/^\s*(?:\/\/|\/?\*)/u.test(wiersz) ? [] : [...bezWyrazen(wiersz).matchAll(SLOWO)].filter(([slowo]) => !SLOWA_JEZYKA.has(slowo)));

const DEKLARACJA = /^(?:(?:export|default|async|abstract|declare) )*(?:function|const|let|class|interface|type|enum)\b/u;

describe('zmiana jednego znaku w każdym wierszu pliku, na którym stoi model, wychodzi pod nazwą tej funkcji', () => {
  const zModeli = wczytajModele(KATALOG, []).flatMap(({ opis }) => Object.entries(opis.kod));
  const pliki = [...Map.groupBy(zModeli, ([plik]) => plik)].map(([plik, wpisy]) => ({ plik, nazwy: new Set(wpisy.flatMap(([, nazwy]) => nazwy)) }));

  it.each(pliki)('$plik', ({ plik, nazwy }) => {
    const wiersze = readFileSync(join(KATALOG, plik), 'utf8').split('\n');
    const deklaracje = czytajDeklaracje(plik, wiersze.join('\n'));
    let naglowek = '';

    const doZepsucia = wiersze.flatMap((wiersz, nr) => {
      if (/^[\p{L}_$]/u.test(wiersz)) naglowek = wiersz;
      const slowo = slowaWiersza(wiersz).at(-1);

      if (!slowo || /^(?:import|export (?:type )?[{*])/u.test(naglowek)) return [];
      const koniecSlowa = slowo.index + slowo[0].length;
      const zNaglowka = slowaWiersza(naglowek).map(([s]) => s).filter((s) => deklaracje.has(s));

      return [{ nr, zmieniony: `${wiersz.slice(0, koniecSlowa)}ź${wiersz.slice(koniecSlowa)}`, czyje: DEKLARACJA.test(naglowek) ? zNaglowka : [PRZY_WCZYTANIU] }];
    });

    const wDeklaracjach = [...Map.groupBy(doZepsucia, ({ czyje }) => czyje.join(' ')).values()];
    const najdluzsza = Math.max(0, ...wDeklaracjach.map((jednej) => jednej.length));

    const niezauwazone = Array.from({ length: najdluzsza }, (_, ktora) => wDeklaracjach.flatMap((jednej) => jednej[ktora] ?? [])).flatMap((poJednejWKazdej) => {
      const zmienione = new Map(poJednejWKazdej.map(({ nr, zmieniony }) => [nr, zmieniony]));
      const jest = czytajDeklaracje(plik, wiersze.map((wiersz, nr) => zmienione.get(nr) ?? wiersz).join('\n'));

      return poJednejWKazdej.filter(({ czyje }) => czyje.every((nazwa) => jest.get(nazwa) === deklaracje.get(nazwa))).map(({ nr }) => `${nr + 1}: ${wiersze[nr] ?? ''}`);
    });

    expect(niezauwazone).toEqual([]);
    expect([...nazwy].filter((nazwa) => !deklaracje.has(nazwa))).toEqual([]);
  });
});
