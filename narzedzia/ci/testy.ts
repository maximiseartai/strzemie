import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { CZASY } from './czasy.ts';
import { mojaCzesc, wczytajCzesc, zCzasem } from './podzial.ts';

interface Raport {
  readonly testResults: readonly { readonly name: string }[];
}

export const PROCESOW_VITESTA = 3;

const KORZEN = join(import.meta.dirname, '../..');

const VITEST = join(KORZEN, 'node_modules/.bin/vitest');

function wszystkiePliki(): string[] {
  const { status, stdout } = spawnSync(VITEST, ['list', '--filesOnly'], { cwd: KORZEN, encoding: 'utf8', maxBuffer: 2 ** 26 });

  if (status !== 0) {
    throw new Error('Vitest nie wypisał listy plików z testami.');
  }

  return stdout.split('\n').map((wiersz) => wiersz.trim()).filter((wiersz) => wiersz.endsWith('.test.ts')).toSorted();
}

function rozne(a: readonly string[], b: readonly string[]): string[] {
  return [...a.filter((plik) => !b.includes(plik)), ...b.filter((plik) => !a.includes(plik))];
}

function wybrane(wszystkie: readonly string[], tylko: readonly string[]): readonly string[] {
  const obce = tylko.filter((plik) => !wszystkie.includes(plik));

  if (obce.length > 0) throw new Error(`Nie ma takich plików z testami: ${obce.join(', ')}.`);

  return tylko.length === 0 ? wszystkie : wszystkie.filter((plik) => tylko.includes(plik));
}

if (import.meta.main) {
  const wszystkie = wybrane(wszystkiePliki(), process.argv.slice(3));

  const czesc = wczytajCzesc(process.argv[2] ?? '1/1');

  const moje = mojaCzesc(zCzasem(wszystkie, CZASY.testy), czesc, PROCESOW_VITESTA);

  const raport = join(mkdtempSync(join(tmpdir(), 'strzemie-testy-')), 'raport.json');

  console.log(`Część ${czesc.nr} z ${czesc.ile}: ${moje.length} z ${wszystkie.length} plików.`);

  const { status } = spawnSync(
    VITEST,
    ['run', ...moje, '--allowOnly=false', `--maxWorkers=${Math.min(PROCESOW_VITESTA, availableParallelism())}`, '--reporter=default', '--reporter=json', `--reporter=${join(import.meta.dirname, 'reporter-czasu.ts')}`, `--outputFile.json=${raport}`],
    { cwd: KORZEN, stdio: 'inherit' },
  );

  const { testResults: wyniki }: Raport = JSON.parse(readFileSync(raport, 'utf8'));

  const inne = rozne(wyniki.map(({ name }) => relative(KORZEN, name)), moje);

  if (inne.length > 0) {
    console.error(`Vitest puścił inne pliki, niż przypadły na tę część: ${inne.join(', ')}.`);
  }

  process.exitCode = status === 0 && inne.length === 0 ? 0 : 1;
}
