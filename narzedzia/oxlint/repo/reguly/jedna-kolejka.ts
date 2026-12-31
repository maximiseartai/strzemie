import { defineRule, type ESTree } from '@oxlint/plugins';

import { nazwaFunkcji } from '../wezly.ts';
import type { Przyklad } from '../przyklad.ts';

const EKRAN = '/aplikacja/web/src/';

const WSPOLNE_MIEJSCE = ['stan/kolejka-watku.ts', 'stan/wykonawcy.ts', 'stan/pracownik.ts'].map((plik) => `${EKRAN}${plik}`);

const WATKI_POZA_EKRANEM = ['/aplikacja/serwer/src/agent/wykonawca-w-watku.ts', '/pakiety/zestaw/src/generuj.ts'];

const KOD_PROGRAMU = /\/(?:aplikacja|pakiety)\/[^/]+\/src\//u;

const KOLEJKI = new Set(['kolejkaWatku', 'kolejkaKawalkow', 'kolejkaPuli']);

const ROZMOWA_Z_WATKIEM = new Set(['postMessage', 'onmessage', 'onmessageerror']);

type Wezel = ESTree.Node;

const jestFunkcja = (wezel: Wezel | undefined | null): boolean => wezel?.type === 'ArrowFunctionExpression' || wezel?.type === 'FunctionExpression' || wezel?.type === 'FunctionDeclaration';

function podanyKolejce(wezel: Wezel): boolean {
  const strzalka = wezel.parent;
  const wywolanie = strzalka?.parent;

  return strzalka?.type === 'ArrowFunctionExpression' && strzalka.body === wezel && wywolanie?.type === 'CallExpression' && wywolanie.arguments[0] === strzalka && KOLEJKI.has(nazwaFunkcji(wywolanie.callee));
}

const metoda = ({ callee }: ESTree.CallExpression): string | null => (callee.type === 'MemberExpression' && callee.property.type === 'Identifier' ? callee.property.name : null);

const pytaKolejke = (wezel: ESTree.CallExpression): boolean => metoda(wezel) === 'zapytaj';

const slucha = (wezel: ESTree.CallExpression): boolean => {
  const [zdarzenie] = wezel.arguments;

  return metoda(wezel) === 'addEventListener' && nazwaFunkcji(wezel.callee) === 'self' && zdarzenie?.type === 'Literal' && zdarzenie.value === 'message';
};

function nazwaOtaczajacej(funkcja: Wezel): string | null {
  if (funkcja.type === 'FunctionDeclaration') return funkcja.id?.name ?? null;

  return funkcja.parent?.type === 'VariableDeclarator' && funkcja.parent.id.type === 'Identifier' ? funkcja.parent.id.name : null;
}

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Wynik z wątku wraca do pytania, z którego powstał, a po awarii ktoś o niej mówi. Pilnuje tego jedna kolejka, więc drugiej nie ma, także przed nią.',
    },
    messages: {
      watek: 'Wątek poza wspólną kolejką. Podaj go wprost do kolejkaWatku, kolejkaKawalkow albo kolejkaPuli z stan/kolejka-watku.ts.',
      rozmowa: 'Z wątkiem rozmawia tylko stan/wykonawcy.ts, a w wątku stan/pracownik.ts. Zapytaj kolejkę, a w pracowniku użyj odpowiadaj albo odpowiadajKawalkami.',
      drugaKolejka: 'Odpowiedź z kolejki idzie dalej do cudzego odbiorcy albo zadaje następne pytanie, więc to druga kolejka przed wspólną. Odbierz ją w tym miejscu, a zapytaj od razu o wszystko: wspólna sama bierze po jednym i zostawia najnowsze.',
    },
  },
  createOnce(context) {
    const watki = new Set<string>();
    const pytajace = new Set<string>();
    const zOdpowiedzi: { readonly wezel: Wezel; readonly wolane: string }[] = [];

    const naEkranie = (): boolean => context.filename.includes(EKRAN);

    const funkcjeWokol = (wezel: Wezel): Wezel[] => {
      const wokol: Wezel[] = [];

      for (let wyzej = wezel.parent; wyzej; wyzej = wyzej.parent) {
        if (jestFunkcja(wyzej)) wokol.push(wyzej);
      }

      return wokol;
    };

    const jestOdbiorca = (funkcja: Wezel): boolean => funkcja.parent?.type === 'CallExpression' && pytaKolejke(funkcja.parent) && funkcja.parent.callee !== funkcja;

    return {
      before() {
        watki.clear();
        watki.add('Worker');
        pytajace.clear();
        zOdpowiedzi.length = 0;

        return KOD_PROGRAMU.test(context.filename) && ![...WSPOLNE_MIEJSCE, ...WATKI_POZA_EKRANEM].some((plik) => context.filename.endsWith(plik));
      },
      ImportDeclaration(wezel) {
        if (!wezel.source.value.includes('?worker')) return;

        for (const { local } of wezel.specifiers) watki.add(local.name);
      },
      NewExpression(wezel) {
        if (watki.has(nazwaFunkcji(wezel.callee)) && !podanyKolejce(wezel)) context.report({ node: wezel, messageId: 'watek' });
      },
      Identifier(wezel) {
        if (naEkranie() && ROZMOWA_Z_WATKIEM.has(wezel.name)) context.report({ node: wezel, messageId: 'rozmowa' });
      },
      CallExpression(wezel) {
        const wokol = funkcjeWokol(wezel);
        const wOdpowiedzi = wokol.some(jestOdbiorca);

        if (naEkranie() && slucha(wezel)) context.report({ node: wezel, messageId: 'rozmowa' });

        if (pytaKolejke(wezel)) {
          for (const funkcja of wokol) {
            const nazwa = nazwaOtaczajacej(funkcja);

            if (nazwa !== null) pytajace.add(nazwa);
          }

          const cudzyOdbior = wezel.arguments.length > 0 && !jestFunkcja(wezel.arguments.at(-1));

          if (wOdpowiedzi || cudzyOdbior) context.report({ node: wezel, messageId: 'drugaKolejka' });
        } else if (wOdpowiedzi && wezel.callee.type === 'Identifier') zOdpowiedzi.push({ wezel, wolane: wezel.callee.name });
      },
      'Program:exit'() {
        for (const { wezel, wolane } of zOdpowiedzi) {
          if (pytajace.has(wolane)) context.report({ node: wezel, messageId: 'drugaKolejka' });
        }
      },
    };
  },
});

const WATEK = "new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' })";

export const zle: readonly Przyklad[] = [
  { nazwa: 'wątek poza wspólną kolejką', plik: 'aplikacja/web/src/roznica/useLicz.ts', tresc: `export const watek = ${WATEK};\n` },
  { nazwa: 'wątek z pliku widoku poza wspólną kolejką', plik: 'aplikacja/web/src/stopa/dobor.ts', tresc: "import Szukacz from './dobor.worker.ts?worker&inline';\n\nexport const watek = new Szukacz();\n" },
  { nazwa: 'wątek zapamiętany obok kolejki', plik: 'aplikacja/web/src/teczka/sprawdzanie.ts', tresc: `import { kolejkaWatku } from '../stan/kolejka-watku.ts';\n\nlet watek: Worker | null = null;\n\nexport const kolejka = kolejkaWatku<never>(() => {\n  watek = ${WATEK};\n\n  return watek;\n});\n` },
  { nazwa: 'własna rozmowa z wątkiem', plik: 'aplikacja/web/src/powierzchnia/wynik.ts', tresc: 'export function wyslij(watek: Worker, praca: string): void {\n  watek.postMessage(praca);\n}\n' },
  { nazwa: 'własny odbiór w wątku', plik: 'aplikacja/web/src/zadania/pracownik.ts', tresc: "import { zNaszegoWatku } from '../stan/watek.ts';\n\nself.onmessage = zNaszegoWatku<number>(() => undefined);\n" },
  { nazwa: 'własny nasłuch w wątku', plik: 'aplikacja/web/src/zadania/pracownik.ts', tresc: "import { zNaszegoWatku } from '../stan/watek.ts';\n\nself.addEventListener('message', zNaszegoWatku<number>(() => undefined));\n" },
  { nazwa: 'druga kolejka przed wspólną', plik: 'aplikacja/web/src/uklad/obwiednia-w-tle.ts', tresc: "import type { KolejkaWatku } from '../stan/kolejka-watku.ts';\n\nconst RAMA = Symbol('rama');\n\nexport function wTle(kolejka: KolejkaWatku<number, number>): (pytanie: number) => void {\n  let najnowsze: number | null = null;\n\n  return function zacznij(pytanie: number): void {\n    kolejka.zapytaj(RAMA, pytanie, () => {\n      if (najnowsze !== null) kolejka.zapytaj(RAMA, najnowsze, () => undefined);\n      najnowsze = null;\n    });\n  };\n}\n" },
  { nazwa: 'druga kolejka przez funkcję', plik: 'aplikacja/web/src/teczka/sprawdzanie.ts', tresc: "import type { KolejkaWatku } from '../stan/kolejka-watku.ts';\n\nconst STROP = Symbol('strop');\n\nexport function nastepny(kolejka: KolejkaWatku<number, number>, elementy: readonly number[]): void {\n  const [element, ...reszta] = elementy;\n\n  if (element !== undefined) {\n    kolejka.zapytaj(STROP, element, () => {\n      nastepny(kolejka, reszta);\n    });\n  }\n}\n" },
  { nazwa: 'odbiór podany dalej do własnej kolejki', plik: 'aplikacja/web/src/uklad/useWidziany.ts', tresc: "import type { KolejkaWatku } from '../stan/kolejka-watku.ts';\n\nconst RAMA = Symbol('rama');\n\nexport const licz = (kolejka: KolejkaWatku<number, number>) => (pytanie: number, oddaj: () => void) => {\n  kolejka.zapytaj(RAMA, pytanie, oddaj);\n};\n" },
  { nazwa: 'wątek Node poza wykonawcą', plik: 'aplikacja/serwer/src/baza.ts', tresc: "import { Worker } from 'node:worker_threads';\n\nexport const watek = new Worker(new URL('./watek.ts', import.meta.url));\n" },
];

export const dobre: readonly Przyklad[] = [
  { nazwa: 'wątek podany wprost kolejce', plik: 'aplikacja/web/src/roznica/useLicz.ts', tresc: `import { kolejkaWatku } from '../stan/kolejka-watku.ts';\n\ninterface Umowa {\n  readonly pytanie: number;\n  readonly odpowiedz: number;\n}\n\nexport const kolejka = kolejkaWatku<Umowa>(() => ${WATEK});\n` },
  { nazwa: 'wszystkie pytania zadane od razu', plik: 'aplikacja/web/src/teczka/sprawdzanie.ts', tresc: "import type { KolejkaWatku } from '../stan/kolejka-watku.ts';\n\nexport function sprawdz(kolejka: KolejkaWatku<number, number>, elementy: readonly number[], zapisz: (n: number | null) => void): void {\n  for (const element of elementy) kolejka.zapytaj(Symbol(element), element, ({ wynik }) => zapisz(wynik));\n}\n" },
];
