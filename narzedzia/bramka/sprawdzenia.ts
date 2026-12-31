import { globSync } from 'node:fs';
import { availableParallelism } from 'node:os';

interface NaGitHubie {
  readonly zadanie: string;
  readonly czesci: number;
  readonly wyborCzesci: (czesc: number, ileCzesci: number) => string;
}

export interface Sprawdzenie {
  readonly id: string;
  readonly polecenie: string;
  readonly dowod: { readonly wzor: RegExp; readonly licz: 'trafienia' | 'liczba'; readonly najmniej: number; readonly czego: string };
  readonly pominiete?: RegExp;
  readonly ostrzezenia?: RegExp;
  readonly maHistorie?: boolean;
  readonly rdzenie: number;
  readonly github: NaGitHubie | { readonly dlaczegoNie: string };
}

const TESTY_VITEST = {
  dowod: { wzor: /^\s*Tests\s.*?(\d+) passed/gmu, licz: 'liczba', najmniej: 1, czego: 'testów' },
  pominiete: /^\s*Tests\s.*?(\d+) skipped/mu,
} as const;

const TESTY_PLAYWRIGHT = {
  maHistorie: true,
  dowod: { wzor: /^\s*(\d+) passed/gmu, licz: 'liczba', najmniej: 1, czego: 'testów' },
  pominiete: /^\s*(\d+) skipped/mu,
} as const;

const TYPY_LINT_BUDOWA = { zadanie: 'Typy, lint i budowa', czesci: 1, wyborCzesci: () => '' } as const;

export const SPRAWDZENIA: readonly Sprawdzenie[] = [
  {
    id: 'szybkosc',
    polecenie: 'npm run szybkosc',
    dowod: { wzor: /^Szybkość: (\d+) pomiarów/gmu, licz: 'liczba', najmniej: 1, czego: 'pomiarów' },
    ostrzezenia: /^Ostrzeżenie: .+$/gmu,
    rdzenie: 4,
    github: { zadanie: 'Szybkość', czesci: 6, wyborCzesci: (czesc, ileCzesci) => ` -- --czesc=${czesc}/${ileCzesci}` },
  },
  {
    id: 'typy',
    polecenie: 'npm run typy',
    dowod: { wzor: /^Typy: (\d+) projektów/gmu, licz: 'liczba', najmniej: globSync(['pakiety/*/package.json', 'aplikacja/*/package.json']).length, czego: 'projektów' },
    rdzenie: 2,
    github: TYPY_LINT_BUDOWA,
  },
  {
    id: 'lint',
    polecenie: 'npm run lint',
    dowod: { wzor: /^Lint: (\d+) plików/gmu, licz: 'liczba', najmniej: 1, czego: 'plików' },
    rdzenie: 1,
    github: TYPY_LINT_BUDOWA,
  },
  {
    id: 'budowa',
    polecenie: 'npm run build && npm run build:strona',
    dowod: { wzor: /✓ built in/gu, licz: 'trafienia', najmniej: 2, czego: 'wersje' },
    rdzenie: 1,
    github: TYPY_LINT_BUDOWA,
  },
  {
    id: 'testy',
    polecenie: `npm test -- --allowOnly=false --maxWorkers=${Math.min(4, Math.max(1, availableParallelism() - 1))}`,
    ...TESTY_VITEST,
    rdzenie: 4,
    github: { zadanie: 'Testy', czesci: 4, wyborCzesci: (czesc, ileCzesci) => ` --shard=${czesc}/${ileCzesci}` },
  },
  {
    id: 'weryfikacja',
    polecenie: 'npm run weryfikacja',
    dowod: { wzor: /^=== \S+\.ts$/gmu, licz: 'trafienia', najmniej: globSync('weryfikacja/{,*/}porownaj*.ts').length, czego: 'porównań' },
    rdzenie: 4,
    github: { zadanie: 'Weryfikacja', czesci: 1, wyborCzesci: () => '' },
  },
  {
    id: 'e2e',
    polecenie: 'node narzedzia/ci/e2e.ts',
    ...TESTY_PLAYWRIGHT,
    rdzenie: 4,
    github: { zadanie: 'Przeglądarka', czesci: 12, wyborCzesci: (czesc, ileCzesci) => ` ${czesc}/${ileCzesci}` },
  },
  {
    id: 'pulpit-windows',
    polecenie: 'npm run spakuj --prefix aplikacja/pulpit && npm test --prefix aplikacja/pulpit',
    ...TESTY_PLAYWRIGHT,
    rdzenie: 4,
    github: { zadanie: 'Program na Windowsie', czesci: 1, wyborCzesci: () => '' },
  },
  {
    id: 'pulpit-linux',
    polecenie: 'npm run spakuj --prefix aplikacja/pulpit && xvfb-run -a npm test --prefix aplikacja/pulpit',
    ...TESTY_PLAYWRIGHT,
    rdzenie: 4,
    github: { zadanie: 'Program na Linuksie', czesci: 1, wyborCzesci: () => '' },
  },
];

export const WYMAGANE: readonly string[] = ['typy', 'lint', 'budowa', 'testy', 'szybkosc', 'weryfikacja', 'e2e', 'pulpit-windows', 'pulpit-linux'];

export function zadaniaNaGitHubie({ github }: Sprawdzenie): string[] {
  if ('dlaczegoNie' in github) {
    return [];
  }

  return github.czesci === 1 ? [github.zadanie] : Array.from({ length: github.czesci }, (_, indeks) => `${github.zadanie}, część ${indeks + 1}`);
}
