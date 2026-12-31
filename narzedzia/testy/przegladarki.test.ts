import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { zaDuzoPrzegladarek } from '../przegladarki/jeden-projekt-naraz.ts';
import { zajmijPrzegladarki, type Komputer } from '../przegladarki/zamek.ts';

const ZAMEK = join(import.meta.dirname, '../przegladarki/zamek.ts');

let mac: Komputer;

const procesy: ChildProcess[] = [];

beforeEach(() => {
  mac = { system: 'darwin', katalogZamka: mkdtempSync(join(tmpdir(), 'strzemie-zamek-')) };
});

afterEach(async () => {
  for (const proces of procesy.splice(0)) {
    await ubij(proces);
  }

  rmSync(mac.katalogZamka, { recursive: true, force: true });
});

async function ubij(proces: ChildProcess): Promise<void> {
  if (proces.exitCode === null && proces.signalCode === null) {
    const koniec = once(proces, 'exit');

    proces.kill('SIGKILL');
    await koniec;
  }
}

async function innaKopiaRepo(): Promise<ChildProcess> {
  const kod = `import { zajmijPrzegladarki } from ${JSON.stringify(ZAMEK)}; zajmijPrzegladarki(${JSON.stringify(mac)}); setInterval(() => globalThis.gc?.(), 5); setTimeout(() => console.log('mam'), 60);`;

  const proces = spawn(process.execPath, ['--expose-gc', '--input-type=module', '--eval', kod], { cwd: tmpdir(), stdio: ['ignore', 'pipe', 'inherit'] });

  procesy.push(proces);
  await once(proces.stdout, 'data');

  return proces;
}

describe('jeden zamek na przeglądarki w całym systemie', () => {
  it('drugi proces słyszy, kto trzyma, od kiedy i co może zrobić', async () => {
    const { pid } = await innaKopiaRepo();

    expect(() => zajmijPrzegladarki(mac)).toThrow(new RegExp(`zajęte od \\d+:\\d+:\\d+ przez .+ \\(proces ${pid}\\)\\. Poczekaj, aż skończą, albo puść test na GitHubie: npm run proba`, 'u'));
  });

  it('po zabiciu procesu zamek zwalnia się sam', async () => {
    await ubij(await innaKopiaRepo());

    expect(() => zajmijPrzegladarki(mac)()).not.toThrow();
  });

  it('po zwolnieniu może go wziąć następny', () => {
    zajmijPrzegladarki(mac)();

    expect(() => zajmijPrzegladarki(mac)()).not.toThrow();
  });

  it('kto odszedł z niczym, nie zdejmuje cudzego zamka', async () => {
    await innaKopiaRepo();

    expect(() => zajmijPrzegladarki(mac)).toThrow('zajęte');
    expect(() => zajmijPrzegladarki(mac)).toThrow('zajęte');
  });

  it('na maszynach GitHuba z Linuksem nie ma na co czekać', async () => {
    await innaKopiaRepo();

    expect(() => zajmijPrzegladarki({ ...mac, system: 'linux' })()).not.toThrow();
  });
});

describe('ile przeglądarek wolno na Macu', () => {
  it.each([
    [['chromium'], 2, 'wolno'],
    [['chromium'], 1, 'wolno'],
    [['chromium'], 3, 'odmowa'],
    [['chromium', 'drugi'], 2, 'odmowa'],
    [[], 2, 'odmowa'],
  ])('projekty %j, procesów %i: %s', (projekty, procesow, wynik) => {
    expect(zaDuzoPrzegladarek('darwin', projekty, procesow) === undefined ? 'wolno' : 'odmowa').toBe(wynik);
  });

  it('na Linuksie bez ograniczeń', () => {
    expect(zaDuzoPrzegladarek('linux', ['chromium', 'drugi'], 8)).toBeUndefined();
  });
});
