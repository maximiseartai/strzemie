import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import { MODEL, PORADA, sprawdzWszystkieDrogi, wczytajDrogi } from './pekanie-drogi.ts';

it('drogi pochodzą z dzisiejszego modelu', () => {
  expect(wczytajDrogi().model, PORADA).toBe(createHash('sha256').update(readFileSync(join(MODEL, 'Pekanie.tla'))).digest('hex'));
});

it('program po każdym kroku pokazuje to samo co model', sprawdzWszystkieDrogi);
