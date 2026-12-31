import { execFile, execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { zapiszProbe } from '../proba/galaz.ts';
import { podsumuj, rozdziel, type JednaProba, type PlanProby } from '../proba/plan.ts';

const KORZEN = join(import.meta.dirname, '../..');

const katalogi: string[] = [];

afterAll(() => {
  for (const katalog of katalogi) {
    rmSync(katalog, { recursive: true, force: true });
  }
});

function pustyKatalog(): string {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-proba-'));

  katalogi.push(katalog);

  return katalog;
}

function git(katalog: string, ...argumenty: readonly string[]): string {
  return execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...argumenty], { cwd: katalog, encoding: 'utf8' }).trim();
}

const DOBRA: JednaProba = { nazwa: 'a.test.ts › gest', wynik: 'przeszła', bledy: [], zdarzenia: '' };

const ZLA: JednaProba = { nazwa: 'a.test.ts › gest', wynik: 'padła', bledy: ['Error: przycisk niewidoczny\n  szczegóły'], zdarzenia: '−1,204 s  pointerdown  (10, 20) button „Rama”' };

const PLAN: PlanProby = { test: 'a.test.ts:5', projekt: 'chromium', testow: 1, powtorzen: [2, 1] };

interface WynikPolecenia {
  readonly kod: number;
  readonly wyjscie: string;
  readonly zdalne: string;
  readonly wypchniete: string;
}

function pusc(powtorzen: readonly number[], proby: readonly JednaProba[]): Promise<WynikPolecenia> {
  const katalog = pustyKatalog();

  const zdalne = join(katalog, 'zdalne.git');

  const wypchniete = join(katalog, 'wypchniete');

  git(katalog, 'init', '--quiet', '--bare', zdalne);
  mkdirSync(join(katalog, 'bin'));
  writeFileSync(join(zdalne, 'hooks/post-receive'), `#!/bin/sh\ncat >> ${wypchniete}\n`);
  chmodSync(join(zdalne, 'hooks/post-receive'), 0o755);
  writeFileSync(join(katalog, 'wynik.json'), JSON.stringify(powtorzen.map((ile, i) => ({ nr: i + 1, proby: proby.slice(0, ile) }))));
  writeFileSync(
    join(katalog, 'bin/gh'),
    `#!/usr/bin/env node
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const a = process.argv.slice(2);
if (a[0] === 'api') console.log('HTTP/2.0 200 OK\\r\\nEtag: "a"\\r\\n\\r\\n' + JSON.stringify({ workflow_runs: [{ id: 7, status: 'completed', head_sha: '', head_branch: null, path: '.github/workflows/proba.yml', html_url: 'https://example.com/7' }] }));
if (a[1] === 'download') for (const w of JSON.parse(readFileSync(${JSON.stringify(join(katalog, 'wynik.json'))}, 'utf8'))) {
const gdzie = a[a.indexOf('--dir') + 1] + '/wynik-' + w.nr;
mkdirSync(gdzie, { recursive: true });
writeFileSync(gdzie + '/wynik-proby.json', JSON.stringify(w));
}
`,
  );
  chmodSync(join(katalog, 'bin/gh'), 0o755);

  return new Promise((gotowe) => {
    execFile(
      process.execPath,
      ['narzedzia/proba/proba.ts', 'kamera.test.ts', '--ile', '3', '--maszyn', '2', '--projekt', 'chromium', '--z-niezapisanymi'],
      {
        cwd: KORZEN,
        env: {
          ...process.env,
          PATH: `${join(katalog, 'bin')}:${process.env['PATH']}`,
          XDG_CACHE_HOME: join(katalog, 'pamiec'),
          GIT_CONFIG_COUNT: '3',
          GIT_CONFIG_KEY_0: 'remote.origin.pushurl',
          GIT_CONFIG_VALUE_0: zdalne,
          GIT_CONFIG_KEY_1: 'user.name',
          GIT_CONFIG_VALUE_1: 'Test',
          GIT_CONFIG_KEY_2: 'user.email',
          GIT_CONFIG_VALUE_2: 'test@example.com',
        },
      },
      (blad, stdout, stderr) => {
        gotowe({ kod: blad === null ? 0 : Number(blad.code), wyjscie: `${stdout}${stderr}`, zdalne: git(zdalne, 'for-each-ref'), wypchniete: existsSync(wypchniete) ? readFileSync(wypchniete, 'utf8') : '' });
      },
    );
  });
}

describe('plan i podsumowanie próby', () => {
  it.each([
    [40, 8, [5, 5, 5, 5, 5, 5, 5, 5]],
    [10, 4, [3, 3, 2, 2]],
    [2, 8, [1, 1]],
  ])('%i powtórzeń na najwyżej %i maszynach', (ile, maszyn, powtorzen) => {
    expect(rozdziel(ile, maszyn)).toEqual(powtorzen);
  });

  it('podaje X z Y, przyczynę i zdarzenia porażki', () => {
    const { przeszlo, razem, pewne, wiersze } = podsumuj(PLAN, [
      { nr: 1, proby: [DOBRA, ZLA] },
      { nr: 2, proby: [DOBRA] },
    ]);

    expect({ przeszlo, razem, pewne }).toEqual({ przeszlo: 2, razem: 3, pewne: true });
    expect(wiersze[0]).toBe('a.test.ts:5 [chromium]: przeszło 2 z 3.');
    expect(wiersze).toContain('  1 × Error: przycisk niewidoczny');
    expect(wiersze.at(-1)).toContain('pointerdown');
  });

  it('maszyna bez wyniku albo test pominięty w tym projekcie to wynik niepewny, a nie zgoda', () => {
    expect(podsumuj(PLAN, [{ nr: 1, proby: [DOBRA, DOBRA] }])).toMatchObject({ pewne: false, przeszlo: 2, razem: 2 });
    expect(podsumuj({ ...PLAN, powtorzen: [1] }, [{ nr: 1, proby: [{ ...DOBRA, wynik: 'pominięta' }] }])).toMatchObject({ pewne: false, razem: 0 });
    expect(podsumuj(PLAN, [])).toMatchObject({ pewne: false });
  });
});

describe('commit próby', () => {
  it('powstaje obok, nie rusza drzewa ani indeksu, a niezapisane zmiany bierze tylko na życzenie', () => {
    const repo = pustyKatalog();

    git(repo, 'init', '--quiet', '--initial-branch', 'main');
    git(repo, 'config', 'user.name', 'Test');
    git(repo, 'config', 'user.email', 'test@example.com');
    writeFileSync(join(repo, 'kod.ts'), 'zapisane\n');
    writeFileSync(join(repo, '.gitignore'), 'sekret\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '--quiet', '--message', 'start');
    writeFileSync(join(repo, 'kod.ts'), 'niezapisane\n');
    writeFileSync(join(repo, 'nowy.ts'), 'nowy\n');
    writeFileSync(join(repo, 'sekret'), 'x\n');

    const przed = [git(repo, 'rev-parse', 'HEAD'), git(repo, 'status', '--porcelain')];

    const zapisana = zapiszProbe(repo, PLAN, false);

    const zeZmianami = zapiszProbe(repo, PLAN, true);

    expect([git(repo, 'rev-parse', 'HEAD'), git(repo, 'status', '--porcelain')]).toEqual(przed);
    expect(git(repo, 'ls-tree', '-r', '--name-only', zapisana)).toBe('.github/proba.json\n.gitignore\nkod.ts');
    expect(git(repo, 'show', `${zapisana}:kod.ts`)).toBe('zapisane');
    expect(git(repo, 'ls-tree', '-r', '--name-only', zeZmianami)).toBe('.github/proba.json\n.gitignore\nkod.ts\nnowy.ts');
    expect(git(repo, 'show', `${zeZmianami}:kod.ts`)).toBe('niezapisane');
    expect(JSON.parse(git(repo, 'show', `${zapisana}:.github/proba.json`))).toEqual(PLAN);
  });
});

describe('całe polecenie z podstawionym GitHubem', () => {
  const TESTOW_W_PLIKU = 4;

  it('wypycha próbę, zbiera wyniki, mówi X z Y i sprząta gałąź', async () => {
    const { kod, wyjscie, zdalne, wypchniete } = await pusc([2 * TESTOW_W_PLIKU, TESTOW_W_PLIKU], [ZLA, ...Array.from({ length: 7 }, () => DOBRA)]);

    expect(wyjscie).toContain('kamera.test.ts [chromium]: przeszło 10 z 12.');
    expect(wyjscie).toContain('pointerdown');
    expect(kod).toBe(1);
    expect(wypchniete.trim().split('\n')).toHaveLength(2);
    expect(wypchniete).toContain('refs/heads/proba/kamera.test.ts-');
    expect(zdalne).toBe('');
  });
});
