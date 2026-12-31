import { defineRule, type ESTree } from '@oxlint/plugins';

import type { Przyklad } from '../przyklad.ts';

const JEDYNA_GRANICA = '/pakiety/silnik/src/granica.ts';

const FUNKCJE_GRANICY = new Set(['odczytaj', 'odczytajJson']);

const ODBIOR_Z_WATKU = 'zNaszegoWatku';

const PAMIEC_PRZEGLADARKI = /^(?:local|session)Storage$/u;

const NIE_ODPOWIEDZ = new Set(['', 'z']);

const WIERSZE_Z_BAZY = new Set(['get', 'all', 'iterate']);

type Wezel = ESTree.Node;

const nazwa = (wezel: Wezel): string => (wezel.type === 'Identifier' ? wezel.name : wezel.type === 'MemberExpression' && wezel.property.type === 'Identifier' ? wezel.property.name : '');

const przedKropka = (wezel: Wezel): string => (wezel.type === 'MemberExpression' ? nazwa(wezel.object) : '');

function idzieDoGranicy(wezel: Wezel): boolean {
  for (let wyzej = wezel.parent; wyzej; wyzej = wyzej.parent) {
    if (wyzej.type === 'CallExpression' && FUNKCJE_GRANICY.has(nazwa(wyzej.callee))) return true;

    if (wyzej.type.endsWith('Statement') || wyzej.type === 'VariableDeclaration') return false;
  }

  return false;
}

const jestFunkcja = (wezel: Wezel | undefined | null): wezel is ESTree.ArrowFunctionExpression | ESTree.Function => wezel?.type === 'ArrowFunctionExpression' || wezel?.type === 'FunctionExpression';

export const regula = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Dane spoza programu mają typ dopiero po sprawdzeniu schematem. Środek programu ufa typom i niczego nie sprawdza drugi raz.',
    },
    messages: {
      wiadomosc: 'Wiadomość między wątkami programu odbierz przez zNaszegoWatku z stan/watek.ts. Obcą podaj do odczytaj(schemat, dane) z @strzemie/silnik/granica.',
      granica: '{{ skad }} to dane spoza programu. Podaj je do odczytaj(schemat, dane) albo odczytajJson(schemat, tekst) z @strzemie/silnik/granica.',
    },
  },
  createOnce(context) {
    const zapytania = new Set<string>();

    const zglos = (node: Wezel, skad: string): void => context.report({ node, messageId: 'granica', data: { skad } });

    const sprawdzOdbiorce = (odbiorca: Wezel | undefined | null, node: Wezel): void => {
      if (jestFunkcja(odbiorca) ? /\bodczytaj(?:Json)?\(/u.test(context.sourceCode.getText(odbiorca)) : odbiorca?.type === 'CallExpression' && nazwa(odbiorca.callee) === ODBIOR_Z_WATKU) return;
      context.report({ node, messageId: 'wiadomosc' });
    };

    return {
      before() {
        zapytania.clear();

        return !context.filename.endsWith(JEDYNA_GRANICA);
      },
      VariableDeclarator({ id, init }) {
        if (id.type === 'Identifier' && init?.type === 'CallExpression' && nazwa(init.callee) === 'prepare') zapytania.add(id.name);
      },
      AssignmentExpression(node) {
        if (nazwa(node.left) === 'onmessage') sprawdzOdbiorce(node.right, node.left);
      },
      CallExpression(node) {
        const metoda = nazwa(node.callee);
        const obiekt = przedKropka(node.callee);

        if (obiekt === 'JSON' && metoda === 'parse') zglos(node.callee, 'JSON.parse');

        if (metoda === 'addEventListener' && node.arguments[0]?.type === 'Literal' && node.arguments[0].value === 'message') sprawdzOdbiorce(node.arguments[1], node.callee);

        if (idzieDoGranicy(node)) return;

        if (metoda === 'json' && !NIE_ODPOWIEDZ.has(obiekt) && node.arguments.length === 0) zglos(node.callee, 'Odpowiedź .json()');

        if (metoda === 'getItem' && PAMIEC_PRZEGLADARKI.test(obiekt)) zglos(node.callee, `Zapis z ${obiekt}`);

        if (WIERSZE_Z_BAZY.has(metoda) && zapytania.has(obiekt)) zglos(node.callee, 'Wiersz z bazy');
      },
    };
  },
});

const PLIK = 'aplikacja/web/src/siatka/nowy.ts';

export const zle: readonly Przyklad[] = [
  { nazwa: 'JSON.parse poza granicą', plik: PLIK, tresc: "export const a = JSON.parse('1');\n" },
  { nazwa: 'odpowiedź serwera bez schematu', plik: PLIK, tresc: 'export async function pobierz(odp: Response) {\n  return odp.json();\n}\n' },
  { nazwa: 'pamięć przeglądarki bez schematu', plik: PLIK, tresc: "export const a = globalThis.localStorage.getItem('klucz');\n" },
  { nazwa: 'wiadomość bez schematu', plik: PLIK, tresc: 'export function sluchaj(w: Worker): void {\n  w.onmessage = ({ data }) => {\n    w.postMessage(data);\n  };\n}\n' },
  { nazwa: 'wiadomość z nasłuchu bez schematu', plik: PLIK, tresc: "export const sluchaj = (w: Worker) => w.addEventListener('message', ({ data }) => w.postMessage(data));\n" },
  { nazwa: 'odbiorca wiadomości schowany za nazwą', plik: PLIK, tresc: 'const odbierz = ({ data }: MessageEvent<number>): number => data;\n\nexport function sluchaj(w: Worker): void {\n  w.onmessage = odbierz;\n}\n' },
  { nazwa: 'wiersz z bazy bez schematu', plik: 'aplikacja/serwer/src/baza.ts', tresc: "import type { DatabaseSync } from 'node:sqlite';\n\nexport function lista(baza: DatabaseSync) {\n  const qLista = baza.prepare('SELECT 1');\n\n  return qLista.all();\n}\n" },
];

export const dobre: readonly Przyklad[] = [
  { nazwa: 'pamięć przeglądarki przez schemat', plik: PLIK, tresc: "import { odczytajJson } from '@strzemie/silnik/granica';\nimport { z } from 'zod';\n\nexport const a = odczytajJson(z.number(), localStorage.getItem('klucz') ?? 'null');\n" },
  { nazwa: 'odpowiedź serwera przez schemat', plik: PLIK, tresc: "import { odczytaj } from '@strzemie/silnik/granica';\nimport { z } from 'zod';\n\nexport async function pobierz(odp: Response) {\n  return odczytaj(z.number(), await odp.json().catch(() => null));\n}\n" },
  { nazwa: 'wiadomość z własnego wątku', plik: PLIK, tresc: "import { zNaszegoWatku } from '../stan/watek.ts';\n\nexport function sluchaj(w: Worker, odbierz: (liczba: number) => void): void {\n  w.onmessage = zNaszegoWatku<number>(odbierz);\n}\n" },
  { nazwa: 'schemat JSON-a to nie odpowiedź', plik: PLIK, tresc: "import { z } from 'zod';\n\nexport const zDowolny = z.json();\n" },
  { nazwa: 'mapa to nie baza', plik: PLIK, tresc: "const mapa = new Map([['a', 1]]);\n\nexport const a = mapa.get('a');\n" },
  { nazwa: 'odpowiedź, którą program sam wysyła', plik: 'aplikacja/serwer/src/api.ts', tresc: 'export const odpowiedz = () => Response.json({ ok: true });\n' },
];
