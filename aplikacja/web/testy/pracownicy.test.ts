import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';

import { pracownikWTescie } from './reczny-watek.ts';

const KOD = join(import.meta.dirname, '../src');

const WATEK = /new URL\('(\.[^']+)', import\.meta\.url\), \{ type: 'module' \}|from '(\.[^']+)\?worker(?:&inline)?'/gu;

const pracownicy = (): string[] => [...new Set(readdirSync(KOD, { recursive: true, encoding: 'utf8' }).filter((plik) => /\.tsx?$/u.test(plik)).flatMap((plik) => [...readFileSync(join(KOD, plik), 'utf8').matchAll(WATEK)].map(([, adres, zImportu]) => join(dirname(plik), adres ?? zImportu ?? ''))))].toSorted();

afterEach(() => vi.unstubAllGlobals());

it.each(pracownicy())('wątek %s słucha pytań, więc ktoś na nie odpowie', async (plik) => {
  const { nasluchow } = pracownikWTescie();
  await import(join(KOD, plik));

  expect(nasluchow()).toBe(1);
});

it('sprawdza wszystkie wątki programu', () => {
  expect(pracownicy().length).toBeGreaterThanOrEqual(9);
});
