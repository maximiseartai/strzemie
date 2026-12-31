import { spawnSync } from 'node:child_process';

const ZMIENIA_WYNIK_WSZEDZIE = /^(?:\.oxlintrc\.json|package(?:-lock)?\.json|narzedzia\/(?:lint|oxlint)\/|(?:.*\/)?tsconfig[^/]*\.json|[^/]+\.config\.ts$)/u;

const SAM_DLUG = 'narzedzia/lint/dlug.json';

export const trzebaSprawdzicWszystko = (zmienione: readonly string[]): boolean => zmienione.some((plik) => plik !== SAM_DLUG && ZMIENIA_WYNIK_WSZEDZIE.test(plik));

function wiersze(...argumenty: readonly string[]): string[] | null {
  const { status, stdout } = spawnSync('git', argumenty, { encoding: 'utf8', maxBuffer: 2 ** 28 });

  return status === 0 ? stdout.split('\0').filter((plik) => plik !== '') : null;
}

export const OD_MAIN = ['--merge-base', 'origin/main'] as const;

export function zmienionePliki(...odKiedy: readonly string[]): ReadonlySet<string> | null {
  const [sledzone, nowe] = [wiersze('diff', '--name-only', '-z', '--diff-filter=d', ...odKiedy), wiersze('ls-files', '-z', '--others', '--exclude-standard')];

  if (sledzone === null || nowe === null) return null;
  const zmienione = [...sledzone, ...nowe];

  return trzebaSprawdzicWszystko(zmienione) ? null : new Set(zmienione);
}
