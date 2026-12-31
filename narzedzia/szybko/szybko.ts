import { execFileSync, spawnSync } from 'node:child_process';
import { relative, resolve } from 'node:path';

import { createVitest } from 'vitest/node';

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

const kodTestow = wszystkie || testy.length > 0 ? spawnSync('npx', ['vitest', 'run', '--maxWorkers=4', ...testy], { stdio: 'inherit' }).status : 0;

process.exitCode = dobreTypyILint && kodTestow === 0 ? 0 : 1;
