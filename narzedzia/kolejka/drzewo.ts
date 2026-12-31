import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { Kandydat, Zmiana } from './paczka.ts';

const DLUG = 'narzedzia/lint/dlug.json';

interface WynikGita {
  readonly dobrze: boolean;
  readonly wyjscie: string;
}

export type OdtworzDlug = (drzewo: string) => string | undefined;

export function sprobujGita(katalog: string, argumenty: readonly string[], srodowisko: Readonly<Record<string, string>> = {}): WynikGita {
  const { status, stdout, stderr } = spawnSync('git', ['-C', katalog, ...argumenty], {
    encoding: 'utf8',
    maxBuffer: 2 ** 28,
    env: { ...process.env, GIT_EDITOR: 'true', ...srodowisko },
  });

  return { dobrze: status === 0, wyjscie: (status === 0 ? stdout : `${stdout}${stderr}`).trim() };
}

export function git(katalog: string, ...argumenty: readonly string[]): string {
  const { dobrze, wyjscie } = sprobujGita(katalog, argumenty);

  if (!dobrze) {
    throw new Error(`git ${argumenty.join(' ')}: ${wyjscie}`);
  }

  return wyjscie;
}

export function opiszZmiane(repo: string, main: string, galaz: string): Zmiana {
  const sha = git(repo, 'rev-parse', `${galaz}^{commit}`);

  return { galaz, sha, pliki: git(repo, 'diff', '--name-only', git(repo, 'merge-base', main, sha), sha).split('\n').filter(Boolean) };
}

export function jestWMain(repo: string, main: string, sha: string): boolean {
  return !git(repo, 'cherry', main, sha)
    .split('\n')
    .some((wiersz) => wiersz.startsWith('+'));
}

export function przygotujDrzewo(repo: string, drzewo: string): void {
  if (!existsSync(join(drzewo, '.git'))) {
    git(repo, 'worktree', 'add', '--detach', drzewo, 'HEAD');
  }

  sprobujGita(drzewo, ['rebase', '--abort']);
  git(drzewo, 'reset', '--hard', '--quiet');
  git(drzewo, 'clean', '-fd', '--quiet');
}

function dolozZmiane(drzewo: string, naCzym: string, { sha }: Zmiana): string | undefined {
  let krok = sprobujGita(drzewo, ['rebase', '--committer-date-is-author-date', '--onto', naCzym, git(drzewo, 'merge-base', naCzym, sha), sha]);

  while (!krok.dobrze) {
    const sporne = git(drzewo, 'diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean);

    if (sporne.length !== 1 || sporne[0] !== DLUG) {
      sprobujGita(drzewo, ['rebase', '--abort']);

      return sporne.length === 0 ? krok.wyjscie : `Konflikt z main w: ${sporne.join(', ')}.`;
    }

    git(drzewo, 'checkout', '--ours', '--', DLUG);
    git(drzewo, 'add', '--', DLUG);
    krok = sprobujGita(drzewo, ['-c', 'core.hooksPath=/dev/null', 'rebase', '--continue']);
  }

  return undefined;
}

export function zbudujKandydata(drzewo: string, main: string, zmiany: readonly Zmiana[], odtworzDlug: OdtworzDlug): Kandydat {
  const pasuja: Zmiana[] = [];

  const niePasuja: { readonly zmiana: Zmiana; readonly powod: string }[] = [];

  let koniec = git(drzewo, 'rev-parse', `${main}^{commit}`);

  for (const zmiana of zmiany) {
    git(drzewo, 'checkout', '--quiet', '--detach', koniec);

    const powod = dolozZmiane(drzewo, koniec, zmiana) ?? odtworzDlug(drzewo);

    if (powod === undefined) {
      if (git(drzewo, 'status', '--porcelain') !== '') {
        const data = git(drzewo, 'log', '-1', '--format=%aI');

        const zapis = sprobujGita(drzewo, ['-c', 'core.hooksPath=/dev/null', 'commit', '--quiet', '--all', '--message', 'chore(lint): dług policzony na main'], {
          GIT_AUTHOR_DATE: data,
          GIT_COMMITTER_DATE: data,
        });

        if (!zapis.dobrze) {
          throw new Error(zapis.wyjscie);
        }
      }

      koniec = git(drzewo, 'rev-parse', 'HEAD');
      pasuja.push(zmiana);
    } else {
      git(drzewo, 'reset', '--hard', '--quiet');
      niePasuja.push({ zmiana, powod });
    }
  }

  git(drzewo, 'checkout', '--quiet', '--detach', koniec);

  return { sha: koniec, zmiany: pasuja, niePasuja };
}
