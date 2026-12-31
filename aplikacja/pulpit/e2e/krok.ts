import { execFile } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';

import { test } from '@playwright/test';

export interface Proces {
  readonly pid: number | undefined;
  wyjscie(): string;
}

const OSTATNICH_WIERSZY = 25;

async function gdzieStoi(pid: number | undefined): Promise<string> {
  if (process.platform !== 'darwin' || pid === undefined) {
    return '';
  }

  const { stdout } = await promisify(execFile)('/usr/bin/sample', [String(pid), '1', '-mayDie']).catch(() => ({ stdout: '' }));

  return stdout.split('\n').slice(0, 80).join('\n');
}

export async function krok<T>(nazwa: string, najdluzejMs: number, { pid, wyjscie }: Proces, praca: () => Promise<T>): Promise<T> {
  return test.step(nazwa, async () => {
    const zegar = new AbortController();

    const zaDlugo = setTimeout(najdluzejMs, undefined, { signal: zegar.signal }).then(async () => {
      const stos = await gdzieStoi(pid);

      throw new Error(`Program stoi na kroku „${nazwa}” od ${najdluzejMs / 1000} s. Co mówił ostatnio:\n${wyjscie().split('\n').slice(-OSTATNICH_WIERSZY).join('\n')}\n${stos}`);
    });

    try {
      return await Promise.race([praca(), zaDlugo]);
    } finally {
      zegar.abort();
      zaDlugo.catch(() => {});
    }
  });
}
