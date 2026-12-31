import { relative, resolve } from 'node:path';

import { createVitest } from 'vitest/node';

export async function testyDlaPlikow(pliki: readonly string[]): Promise<Map<string, string[]>> {
  const vitest = await createVitest({ watch: false });

  const testy = new Map<string, string[]>();

  for (const plik of pliki) {
    vitest.config.related = [resolve(plik)];

    testy.set(plik, (await vitest.getRelevantTestSpecifications()).map(({ moduleId }) => relative(process.cwd(), moduleId)));
  }

  await vitest.close();

  return testy;
}
