import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

let katalog: string;

beforeEach(() => { katalog = mkdtempSync(join(tmpdir(), 'strzemie-pdf-')); });

afterEach(() => rmSync(katalog, { recursive: true, force: true }));

it.fails('ktoś wybiera miejsce na PDF, a w tym czasie agent zmienia dokument: w pliku jest to, co było w podglądzie', () => {
  const wPliku = execFileSync(process.execPath, [join(import.meta.dirname, 'pulpit-bez-electrona.ts'), katalog], { encoding: 'utf8', env: { ...process.env, STRZEMIE_DANE: katalog }, stdio: ['ignore', 'pipe', 'inherit'], timeout: 20_000 });
  expect(wPliku).toBe('podgląd z chwili kliknięcia');
});
