import { execFileSync, spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { relative, resolve } from 'node:path';

import { createVitest } from 'vitest/node';

import { minut, PLIKI_TESTOW, porownajDla } from '../vitest/gdzie-szybciej.ts';
import { puscNaraz, TYPY_I_LINT } from './naraz.ts';
import { wybierzTesty } from './wybierz-testy.ts';

function wierszeGita(...argumenty: readonly string[]): string[] {
  return execFileSync('git', argumenty, { encoding: 'utf8' }).split('\n').filter(Boolean);
}

async function testyDlaPlikow(pliki: readonly string[]): Promise<Map<string, string[]>> {
  const vitest = await createVitest({ watch: false });

  const testy = new Map<string, string[]>();

  for (const plik of pliki) {
    vitest.config.related = [resolve(plik)];

    testy.set(plik, (await vitest.getRelevantTestSpecifications()).map(({ moduleId }) => relative(process.cwd(), moduleId)));
  }

  await vitest.close();

  return testy;
}

const zmienione = [...new Set([...wierszeGita('diff', '--name-only', '--diff-filter=d', '--merge-base', 'origin/main'), ...wierszeGita('ls-files', '--others', '--exclude-standard')])];

const [dobreTypyILint, testyDla] = await Promise.all([puscNaraz(...TYPY_I_LINT), testyDlaPlikow(zmienione)]);

const { wszystkie, dlaczego, testy } = wybierzTesty(zmienione, testyDla);

console.log(`Testy: ${wszystkie ? 'wszystkie' : 'dotknięte zmianą'}, bo ${dlaczego}. Przeglądarkę i weryfikację sprawdzi bramka.`);

async function puscTesty(): Promise<number | null> {
  if (!wszystkie && testy.length === 0) return 0;
  const { gdzie, tutajS, naGitHubieS } = await porownajDla(wszystkie ? globSync(PLIKI_TESTOW) : testy);

  if (gdzie === 'GitHub') {
    console.log(`Tutaj trwałoby to około ${minut(tutajS)}, na GitHubie około ${minut(naGitHubieS)}.`);

    return spawnSync(process.execPath, ['narzedzia/zdalnie/zdalnie.ts', 'testy', '--z-niezapisanymi'], { stdio: 'inherit' }).status;
  }

  return spawnSync('npx', ['vitest', 'run', '--maxWorkers=4', ...testy], { stdio: 'inherit', env: { ...process.env, STRZEMIE_TESTY_TUTAJ: '1' } }).status;
}

const kodTestow = await puscTesty();

process.exitCode = dobreTypyILint && kodTestow === 0 ? 0 : 1;
