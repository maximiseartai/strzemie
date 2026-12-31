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

export function zapiszProbe(repo: string, plan: PlanProby, zNiezapisanymi: boolean): string {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-proba-'));

  const indeks = join(katalog, 'indeks');

  try {
    copyFileSync(git(repo, ['rev-parse', '--path-format=absolute', '--git-path', 'index']), indeks);
    git(repo, zNiezapisanymi ? ['add', '--all'] : ['read-tree', 'HEAD'], { indeks });

    const planWGicie = git(repo, ['hash-object', '-w', '--stdin'], { wejscie: `${JSON.stringify(plan, null, 2)}\n` });

    git(repo, ['update-index', '--add', '--cacheinfo', `100644,${planWGicie},${PLIK_PLANU}`], { indeks });

    return git(repo, ['commit-tree', git(repo, ['write-tree'], { indeks }), '-p', 'HEAD', '-m', `proba: ${plan.test} [${plan.projekt}]`]);
  } finally {
    rmSync(katalog, { recursive: true });
  }
}
