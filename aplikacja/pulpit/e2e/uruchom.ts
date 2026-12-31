import { spawn, type ChildProcess } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, expect, type Page } from '@playwright/test';

export const CIERPLIWOSC = process.env.CI ? 30_000 : 7_000;

export interface Uruchomienie {
  readonly plik: string;
  readonly dane: string;
  readonly argumenty?: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

export interface Uruchomiony {
  readonly okno: Page;
  wyjscie(): string;
  zamknij(): Promise<void>;
  ubij(): Promise<void>;
}

const ZMIENNE_TERMINALA = new Set(['NO_COLOR', 'FORCE_COLOR']);

export function srodowiskoJakPoDwukliku(): Record<string, string> {
  return Object.fromEntries(Object.entries(process.env).flatMap(([nazwa, wartosc]) => (wartosc === undefined || ZMIENNE_TERMINALA.has(nazwa) ? [] : [[nazwa, wartosc]])));
}

function poprosOKoniecJakKrzyzyk(proces: ChildProcess): void {
  if (process.platform === 'win32') {
    spawn('taskkill', ['/PID', String(proces.pid)]);
  } else {
    proces.kill('SIGTERM');
  }
}

export const BEZ_AWARII = '0x0';

const jakPokazujeWindows = (kod: number | null, sygnal: string | null): string => (kod === null ? String(sygnal) : `0x${(kod >>> 0).toString(16)}`);

const kodWyjscia = (proces: ChildProcess): Promise<string> => new Promise((gotowe) => {
  proces.once('exit', (kod, sygnal) => gotowe(jakPokazujeWindows(kod, sygnal)));
});

export async function uruchomDoKonca(plik: string, env: Readonly<Record<string, string>>, argumenty: readonly string[] = []): Promise<{ readonly kod: string; readonly wyjscie: string }> {
  const proces = spawn(plik, argumenty, { env, stdio: ['ignore', 'ignore', 'pipe'] });
  const koniec = kodWyjscia(proces);

  let wyjscie = '';

  for await (const kawalek of proces.stderr.setEncoding('utf8')) {
    wyjscie += String(kawalek);
  }

  return { kod: await koniec, wyjscie };
}

async function poczekajNaPort(dane: string): Promise<string> {
  const plik = join(dane, 'DevToolsActivePort');

  let tresc = '';

  await expect
    .poll(async () => {
      tresc = await readFile(plik, 'utf8').catch(() => '');

      return tresc;
    }, { message: plik, timeout: CIERPLIWOSC })
    .toContain('\n');

  return tresc.slice(0, tresc.indexOf('\n'));
}

export async function uruchomProgram({ plik, dane, argumenty = [], env }: Uruchomienie): Promise<Uruchomiony> {
  await rm(join(dane, 'DevToolsActivePort'), { force: true });

  const proces = spawn(plik, ['--remote-debugging-port=0', ...argumenty], { env, stdio: ['ignore', 'ignore', 'pipe'] });

  let wyjscie = '';

  proces.stderr.setEncoding('utf8').on('data', (kawalek: string) => {
    wyjscie += kawalek;
  });

  const most = await chromium.connectOverCDP(`http://127.0.0.1:${await poczekajNaPort(dane)}`);

  const [kontekst] = most.contexts();

  if (kontekst === undefined) {
    throw new Error('Program nie ma okna.');
  }

  const okno = kontekst.pages()[0] ?? (await kontekst.waitForEvent('page'));

  okno.setDefaultTimeout(CIERPLIWOSC);
  await okno.waitForLoadState();

  return {
    okno,
    wyjscie: () => wyjscie,
    async zamknij() {
      const koniec = kodWyjscia(proces);

      poprosOKoniecJakKrzyzyk(proces);
      expect(await koniec, 'kod wyjścia programu').toBe(BEZ_AWARII);
      await most.close();
    },
    async ubij() {
      await most.close();

      if (proces.exitCode === null && proces.signalCode === null) {
        proces.kill('SIGKILL');
      }
    },
  };
}
