import { setTimeout } from 'node:timers/promises';

import { expect, it } from 'vitest';

import { pilnujCzasuProcesora } from '../../vitest/czas-procesora.ts';

pilnujCzasuProcesora(() => 200);

it('liczy dłużej, niż wolno', () => {
  const start = process.cpuUsage();

  while (process.cpuUsage(start).user < 300_000) {
    Math.cbrt(performance.now());
  }

  expect(true).toBe(true);
});

it('długo czeka, bo komputer jest zajęty', async () => {
  await setTimeout(400);

  expect(true).toBe(true);
});
