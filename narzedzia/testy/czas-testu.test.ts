import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beforeAll, expect, it } from 'vitest';

import { NAJDLUZSZY_TEST_MS, USTAWIENIA_TESTOW } from '../vitest/ustawienia.ts';

const KORZEN = join(import.meta.dirname, '../..');

interface WynikPliku {
  readonly name: string;
  readonly status: string;
  readonly message: string;
  readonly assertionResults: readonly { readonly title: string; readonly status: string; readonly failureMessages: readonly string[] }[];
}

async function wynikPrzykladow(): Promise<readonly WynikPliku[]> {
  const katalog = await mkdtemp(join(tmpdir(), 'strzemie-czas-'));

  const raport = join(katalog, 'raport.json');

  await new Promise((gotowe) => {
    execFile(
      join(KORZEN, 'node_modules/.bin/vitest'),
      ['run', '--config', 'narzedzia/testy/przyklady/vitest.config.ts', '--reporter=json', `--outputFile=${raport}`],
      { cwd: KORZEN },
      gotowe,
    );
  });

  const { testResults }: { readonly testResults: readonly WynikPliku[] } = JSON.parse(await readFile(raport, 'utf8'));

  await rm(katalog, { recursive: true });

  return testResults;
}

let przyklady: readonly WynikPliku[] = [];

beforeAll(async () => {
  przyklady = await wynikPrzykladow();
});

const przyklad = (plik: string): WynikPliku | undefined => przyklady.find(({ name }) => name.endsWith(plik));

it('test, który za długo liczy, zgłasza się sam, a ten, który tylko czeka na zajęty komputer, przechodzi', () => {
  const [liczy, czeka] = przyklad('dlugie-testy.ts')?.assertionResults ?? [];

  expect(liczy).toMatchObject({ title: 'liczy dłużej, niż wolno', status: 'failed', failureMessages: [expect.stringContaining('Podziel go na mniejsze testy')] });
  expect(czeka).toMatchObject({ title: 'długo czeka, bo komputer jest zajęty', status: 'passed' });
});

it('plik z samych krótkich testów, który razem trwa za długo, pada i mówi, żeby go podzielić', () => {
  const plik = przyklad('dlugi-plik.ts');

  expect(plik?.assertionResults.map(({ status }) => status)).toEqual(['passed', 'passed', 'passed', 'passed']);
  expect(plik).toMatchObject({ status: 'failed', message: expect.stringContaining('podziel na pliki według tematu') });
});

it('limit zegara jest co najmniej dziesięć razy dłuższy od najdłuższego dozwolonego testu', () => {
  expect(USTAWIENIA_TESTOW.testTimeout).toBeGreaterThanOrEqual(10 * NAJDLUZSZY_TEST_MS);
  expect(USTAWIENIA_TESTOW.hookTimeout).toBe(USTAWIENIA_TESTOW.testTimeout);
});
