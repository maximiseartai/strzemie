import { setTimeout } from 'node:timers/promises';

import { expect, it } from 'vitest';

import { pilnujCzasuPliku } from '../../vitest/czas-procesora.ts';

pilnujCzasuPliku(300);

it.each([1, 2, 3, 4])('krótki test %i', async () => {
  await setTimeout(100);

  expect(true).toBe(true);
});
