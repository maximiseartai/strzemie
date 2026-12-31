import { basename, extname } from 'node:path';

import { isScalar, Lexer, parseAllDocuments, visit } from 'yaml';

import { jestWierszemLicencji } from '../oxlint/repo/licencja.ts';

export interface Uwaga {
  readonly plik: string;
  readonly linia: number;
  readonly regula: string;
  readonly powod: string;
  readonly wartosc: number;
}

type Znalezisko = Pick<Uwaga, 'linia' | 'regula' | 'powod'>;

type Sprawdzenie = (tresc: string) => Znalezisko[];

interface Napis {
  readonly otwarcie: string;
  readonly zamkniecie: string;
  readonly ucieczka: boolean;
}

interface Skladnia {
  readonly napisy: readonly Napis[];
  readonly komentarze: readonly { readonly otwarcie: string; readonly zamkniecie: string }[];
}

export const KOMENTARZ = 'repo/bez-komentarzy';

export const DYREKTYWA = 'repo/dyrektywa-lintu';

export const NIECZYTELNY = 'repo/nieczytelny-plik';

export const NIEZNANY = 'repo/nieznany-plik';

export const WIEDZA = 'repo/wiedza-poza-repo';

export const GEST_POZA_WSPOLNYM = 'repo/jeden-gest-palca';

export const UKLAD_W_RUCHU = 'repo/uklad-bez-ruchu';

const DYREKTYWA_LINTU = /\b(?:oxlint|eslint)-(?:disable|enable)/u;

const CSS: Skladnia = {
  napisy: [
    { otwarcie: '"', zamkniecie: '"', ucieczka: true },
    { otwarcie: "'", zamkniecie: "'", ucieczka: true },
  ],
  komentarze: [{ otwarcie: '/*', zamkniecie: '*/' }],
};

const TOML: Skladnia = {
  napisy: [
    { otwarcie: '"""', zamkniecie: '"""', ucieczka: true },
    { otwarcie: "'''", zamkniecie: "'''", ucieczka: false },
    { otwarcie: '"', zamkniecie: '"', ucieczka: true },
    { otwarcie: "'", zamkniecie: "'", ucieczka: false },
  ],
  komentarze: [{ otwarcie: '#', zamkniecie: '\n' }],
};

const STRINGS: Skladnia = {
  napisy: [{ otwarcie: '"', zamkniecie: '"', ucieczka: true }],
  komentarze: [
    { otwarcie: '/*', zamkniecie: '*/' },
    { otwarcie: '//', zamkniecie: '\n' },
  ],
};

const POWERSHELL: Skladnia = {
  napisy: [
    { otwarcie: "'", zamkniecie: "'", ucieczka: false },
    { otwarcie: '"', zamkniecie: '"', ucieczka: false },
  ],
  komentarze: [
    { otwarcie: '<#', zamkniecie: '#>' },
    { otwarcie: '#', zamkniecie: '\n' },
  ],
};

const ZNACZNIKI: Skladnia = { napisy: [], komentarze: [{ otwarcie: '<!--', zamkniecie: '-->' }] };

function numerLinii(tresc: string, pozycja: number): number {
  return tresc.slice(0, pozycja).split('\n').length;
}

function koniecNapisu(tresc: string, poczatek: number, napis: Napis): number {
  let pozycja = poczatek + napis.otwarcie.length;

  while (pozycja < tresc.length && !tresc.startsWith(napis.zamkniecie, pozycja)) {
    pozycja += napis.ucieczka && tresc.charAt(pozycja) === '\\' ? 2 : 1;
  }

  return pozycja + napis.zamkniecie.length;
}

function komentarzeSkladni(skladnia: Skladnia, powod: string): Sprawdzenie {
  return (tresc) => {
    const znalezione: Znalezisko[] = [];

    let pozycja = 0;

    while (pozycja < tresc.length) {
      const miejsce = pozycja;

      const napis = skladnia.napisy.find(({ otwarcie }) => tresc.startsWith(otwarcie, miejsce));

      const komentarz = skladnia.komentarze.find(({ otwarcie }) => tresc.startsWith(otwarcie, miejsce));

      if (napis !== undefined) {
        pozycja = koniecNapisu(tresc, miejsce, napis);
      } else if (komentarz !== undefined) {
        const poczatekTresci = miejsce + komentarz.otwarcie.length;

        const koniec = tresc.indexOf(komentarz.zamkniecie, poczatekTresci);

        const koniecTresci = koniec === -1 ? tresc.length : koniec;

        if (!jestWierszemLicencji(tresc.slice(poczatekTresci, koniecTresci))) {
          znalezione.push({ linia: numerLinii(tresc, miejsce), regula: KOMENTARZ, powod });
        }

        pozycja = koniecTresci + komentarz.zamkniecie.length;
      } else {
        pozycja += 1;
      }
    }

    return znalezione;
  };
}

function wiersze(wzor: RegExp, regula: string, powod: string): Sprawdzenie {
  return (tresc) => tresc.split('\n').flatMap((wiersz, indeks) => (wzor.test(wiersz) ? [{ linia: indeks + 1, regula, powod }] : []));
}

const kodJs = wiersze(DYREKTYWA_LINTU, DYREKTYWA, 'Usuń dyrektywę lintu. Popraw kod albo zmień regułę w .oxlintrc.json, żeby było widać to w przeglądzie.');

const komentarzeCss = komentarzeSkladni(CSS, 'Usuń komentarz CSS.');

const gestWCss = wiersze(/\btouch-action\s*:\s*(?:none|pan-)/u, GEST_POZA_WSPOLNYM, 'Usuń touch-action i podłącz element przez gest albo gestWBok z ui/gest.ts. Samo touch-action zostawia w Chrome rozpęd, który połyka następne stuknięcie.');

const PRZEJSCIE = /\btransition(?:-property)?\s*:([^;}]*)/gu;

const PRZESUWA_SASIADOW = /\b(?:height|max-height|min-height|block-size|grid-template-rows|margin(?:-\w+)*)\b/u;

const ukladWRuchu: Sprawdzenie = (tresc) => [...tresc.matchAll(PRZEJSCIE)].flatMap(({ index, 1: wlasnosci = '' }) =>
  PRZESUWA_SASIADOW.test(wlasnosci)
    ? [{ linia: numerLinii(tresc, index), regula: UKLAD_W_RUCHU, powod: 'Przejście wysokości albo marginesu przesuwa przyciski pod palcem. Zmień układ od razu, a animuj opacity albo transform.' }]
    : [],
);

const css: Sprawdzenie = (tresc) => [...komentarzeCss(tresc), ...gestWCss(tresc), ...ukladWRuchu(tresc)];

function blokiSkryptow(tresc: string): (readonly [number, number])[] {
  const bloki: (readonly [number, number])[] = [];

  for (const dokument of parseAllDocuments(tresc)) {
    visit(dokument, {
      Pair(_, { key, value }) {
        if (isScalar(key) && key.value === 'run' && isScalar(value) && value.range && (value.type === 'BLOCK_LITERAL' || value.type === 'BLOCK_FOLDED')) {
          bloki.push([value.range[0], value.range[1]]);
        }
      },
    });
  }

  return bloki;
}

const yaml: Sprawdzenie = (tresc) => {
  const znalezione: Znalezisko[] = [];

  let pozycja = 0;

  for (const token of new Lexer().lex(tresc)) {
    if (token.startsWith('#')) {
      znalezione.push({ linia: numerLinii(tresc, pozycja), regula: KOMENTARZ, powod: 'Usuń komentarz z pliku YAML.' });
    }

    pozycja += token.length;
  }

  for (const [poczatek, koniec] of blokiSkryptow(tresc)) {
    const pierwszaLinia = numerLinii(tresc, poczatek);

    tresc
      .slice(poczatek, koniec)
      .split('\n')
      .forEach((wiersz, indeks) => {
        if (indeks > 0 && /^\s*#/u.test(wiersz)) {
          znalezione.push({ linia: pierwszaLinia + indeks, regula: KOMENTARZ, powod: 'Usuń komentarz z bloku skryptu.' });
        }
      });
  }

  return znalezione;
};

const json: Sprawdzenie = (tresc) => {
  try {
    JSON.parse(tresc);
  } catch {
    return [{ linia: 1, regula: NIECZYTELNY, powod: 'Plik nie jest czystym JSON-em: ma komentarz albo błąd składni.' }];
  }

  return [...tresc.matchAll(/"\/\/[^"\\]*"\s*:/gu)].map(({ index }) => ({
    linia: numerLinii(tresc, index),
    regula: KOMENTARZ,
    powod: 'Usuń klucz, który jest komentarzem.',
  }));
};

const komentarzeZnacznikow = komentarzeSkladni(ZNACZNIKI, 'Usuń komentarz HTML.');

const znaczniki: Sprawdzenie = (tresc) => [
  ...komentarzeZnacznikow(tresc),
  ...[...tresc.matchAll(/<(?:script|style)\b[^>]*>\s*(?!\s|<\/)/gu)].map(({ index }) => ({
    linia: numerLinii(tresc, index),
    regula: NIECZYTELNY,
    powod: 'Przenieś skrypt albo styl do osobnego pliku, bo tu lint go nie widzi.',
  })),
];

const bezSprawdzania: Sprawdzenie = () => [];

const ROZSZERZENIA_OXLINT = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts'];

const PROZA = ['.md'];

const DANE = ['.csv', '.txt', '.str', '.png'];

const ZAPISANE_PRZEZ_PROGRAM = ['.lock', '.snap'];

const JESZCZE_BEZ_ZAKAZU = ['.py'];

const SPRAWDZENIA_NAZW = new Map<string, Sprawdzenie>([
  ['.gitattributes', wiersze(/^\s*#/u, KOMENTARZ, 'Usuń komentarz z .gitattributes.')],
  ['.gitignore', wiersze(/^\s*#/u, KOMENTARZ, 'Usuń komentarz z .gitignore.')],
  ['LICENSE', bezSprawdzania],
  ['gest-palca.css', komentarzeCss],
  ['pre-commit', wiersze(/^\s*#(?!!)/u, KOMENTARZ, 'Usuń komentarz z hooka.')],
]);

const SPRAWDZENIA_ROZSZERZEN = new Map<string, Sprawdzenie>([
  ...ROZSZERZENIA_OXLINT.map((rozszerzenie) => [rozszerzenie, kodJs] as const),
  ...[...PROZA, ...DANE, ...ZAPISANE_PRZEZ_PROGRAM, ...JESZCZE_BEZ_ZAKAZU].map((rozszerzenie) => [rozszerzenie, bezSprawdzania] as const),
  ['.yml', yaml],
  ['.yaml', yaml],
  ['.json', json],
  ['.css', css],
  ['.toml', komentarzeSkladni(TOML, 'Usuń komentarz TOML.')],
  ['.strings', komentarzeSkladni(STRINGS, 'Usuń komentarz z pliku .strings.')],
  ['.nsh', wiersze(/^\s*[;#]/u, KOMENTARZ, 'Usuń komentarz ze skryptu instalatora.')],
  ['.ps1', komentarzeSkladni(POWERSHELL, 'Usuń komentarz ze skryptu PowerShella.')],
  ['.html', znaczniki],
  ['.svg', znaczniki],
]);

export function jestDlaOxlinta(plik: string): boolean {
  return ROZSZERZENIA_OXLINT.includes(extname(plik));
}

function sprawdzenie(plik: string): Sprawdzenie | undefined {
  return SPRAWDZENIA_NAZW.get(basename(plik)) ?? SPRAWDZENIA_ROZSZERZEN.get(extname(plik));
}

export function sprawdzReszte(plik: string, wczytaj: () => string): Uwaga[] {
  const sprawdz = sprawdzenie(plik);

  const znalezione =
    sprawdz === undefined
      ? [{ linia: 1, regula: NIEZNANY, powod: 'Dopisz ten typ pliku do narzedzia/lint/reszta.ts, bo lint nie wie, jak go sprawdzić.' }]
      : sprawdz === bezSprawdzania
        ? []
        : sprawdz(wczytaj());

  return znalezione.map((znalezisko) => ({ ...znalezisko, plik, wartosc: 1 }));
}
