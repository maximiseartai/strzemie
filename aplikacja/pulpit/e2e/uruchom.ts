import { spawn, type ChildProcess } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

import { chromium, expect, type Browser, type Page } from '@playwright/test';

import { krok, type Proces } from './krok.ts';

export const CIERPLIWOSC = process.env.CI ? 30_000 : 15_000;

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

export function poprosOKoniecJakKrzyzyk(proces: ChildProcess): void {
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

  for (;;) {
    const tresc = await readFile(plik, 'utf8').catch(() => '');

    if (tresc.includes('\n')) {
      return tresc.slice(0, tresc.indexOf('\n'));
    }

    await setTimeout(50);
  }
}

async function podlaczSie(dane: string, program: Proces): Promise<{ most: Browser; okno: Page }> {
  const port = await krok('start procesu', CIERPLIWOSC, program, () => poczekajNaPort(dane));

  const most = await krok('połączenie z programem', CIERPLIWOSC, program, () => chromium.connectOverCDP(`http://127.0.0.1:${port}`));

  const [kontekst] = most.contexts();

  if (kontekst === undefined) {
    throw new Error('Program nie ma okna.');
  }

  const okno = await krok('okno', CIERPLIWOSC, program, async () => kontekst.pages()[0] ?? (await kontekst.waitForEvent('page')));

  okno.setDefaultTimeout(CIERPLIWOSC);
  await krok('strona w oknie', CIERPLIWOSC, program, () => okno.waitForLoadState());

  return { most, okno };
}

export async function uruchomProgram({ plik, dane, argumenty = [], env }: Uruchomienie): Promise<Uruchomiony> {
  await rm(join(dane, 'DevToolsActivePort'), { force: true });

  const proces = spawn(plik, ['--remote-debugging-port=0', ...argumenty], { env: { ...env, STRZEMIE_DZIENNIK: '1' }, stdio: ['ignore', 'ignore', 'pipe'] });

  const koniec = kodWyjscia(proces);

  let tekst = '';

  proces.stderr.setEncoding('utf8').on('data', (kawalek: string) => {
    tekst += kawalek;
  });

  const program: Proces = { pid: proces.pid, wyjscie: () => tekst };

  const { most, okno } = await podlaczSie(dane, program).catch((blad: Error) => {
    proces.kill('SIGKILL');

    throw blad;
  });

  return {
    okno,
    wyjscie: program.wyjscie,
    async zamknij() {
      const kod = await krok('zamknięcie programu', CIERPLIWOSC, program, () => {
        poprosOKoniecJakKrzyzyk(proces);

        return koniec;
      });

      expect(kod, 'kod wyjścia programu').toBe(BEZ_AWARII);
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
