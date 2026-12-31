import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import { NAJDLUZSZY_TEST_MS, USTAWIENIA_TESTOW } from '../vitest/ustawienia.ts';

const KORZEN = join(import.meta.dirname, '../..');

async function wynikPrzykladow(): Promise<string> {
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

  const tresc = await readFile(raport, 'utf8');

  await rm(katalog, { recursive: true });

  return tresc;
}

it('test, który za długo liczy, zgłasza się sam, a ten, który tylko czeka na zajęty komputer, przechodzi', async () => {
  const { testResults }: { readonly testResults: readonly { readonly assertionResults: readonly { readonly title: string; readonly status: string; readonly failureMessages: readonly string[] }[] }[] } =
    JSON.parse(await wynikPrzykladow());

  const [liczy, czeka] = testResults[0]?.assertionResults ?? [];

  expect(liczy).toMatchObject({ title: 'liczy dłużej, niż wolno', status: 'failed', failureMessages: [expect.stringContaining('Podziel go na mniejsze testy')] });
  expect(czeka).toMatchObject({ title: 'długo czeka, bo komputer jest zajęty', status: 'passed' });
});

it('limit zegara jest co najmniej dziesięć razy dłuższy od najdłuższego dozwolonego testu', () => {
  expect(USTAWIENIA_TESTOW.testTimeout).toBeGreaterThanOrEqual(10 * NAJDLUZSZY_TEST_MS);
  expect(USTAWIENIA_TESTOW.hookTimeout).toBe(USTAWIENIA_TESTOW.testTimeout);
});
