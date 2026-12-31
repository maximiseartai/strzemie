import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { PLIK_PLANU, type PlanProby } from './plan.ts';

export interface OpcjeGita {
  readonly wejscie?: string;
  readonly indeks?: string;
}

export function git(repo: string, argumenty: readonly string[], { wejscie = '', indeks = '' }: OpcjeGita = {}): string {
  const { status, stdout, stderr } = spawnSync('git', ['-C', repo, ...argumenty], {
    encoding: 'utf8',
    input: wejscie,
    maxBuffer: 2 ** 28,
    env: indeks === '' ? process.env : { ...process.env, GIT_INDEX_FILE: indeks },
  });

  if (status !== 0) {
    throw new Error(`git ${argumenty.join(' ')}: ${stderr.trim()}`);
  }

  return stdout.trim();
}

export function niezapisane(repo: string): string[] {
  return git(repo, ['status', '--porcelain', '--untracked-files=all']).split('\n').filter(Boolean);
}

interface NowyPlik {
  readonly sciezka: string;
  readonly tresc: string;
  readonly opis: string;
}

export function commitZPlikiem(repo: string, { sciezka, tresc, opis }: NowyPlik, zNiezapisanymi: boolean): string {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-proba-'));

  const indeks = join(katalog, 'indeks');

  try {
    copyFileSync(git(repo, ['rev-parse', '--path-format=absolute', '--git-path', 'index']), indeks);
    git(repo, zNiezapisanymi ? ['add', '--all'] : ['read-tree', 'HEAD'], { indeks });

    const plikWGicie = git(repo, ['hash-object', '-w', '--stdin'], { wejscie: tresc });

    git(repo, ['update-index', '--add', '--cacheinfo', `100644,${plikWGicie},${sciezka}`], { indeks });

    return git(repo, ['commit-tree', git(repo, ['write-tree'], { indeks }), '-p', 'HEAD', '-m', opis]);
  } finally {
    rmSync(katalog, { recursive: true });
  }
}

export const zapiszProbe = (repo: string, plan: PlanProby, zNiezapisanymi: boolean): string =>
  commitZPlikiem(repo, { sciezka: PLIK_PLANU, tresc: `${JSON.stringify(plan, null, 2)}\n`, opis: `proba: ${plan.test} [${plan.projekt}]` }, zNiezapisanymi);
