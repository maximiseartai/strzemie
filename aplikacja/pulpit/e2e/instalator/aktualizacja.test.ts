import { execFile } from 'node:child_process';
import { globSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';

import { expect, test } from '@playwright/test';

import { otworzObciazenia, wpiszSile, zacznijOdBelki } from '../aplikacja.ts';
import { srodowiskoJakPoDwukliku, uruchomProgram, type Uruchomiony } from '../uruchom.ts';
import { instalatorWydania, wystawWydania, type SerwerWydan } from './serwer-wydan.ts';
import { katalogDanych, katalogPamieciOkna, odinstalujPoCichu, plikZainstalowanego, zainstalowanaWersja } from './windows.ts';

test.describe.configure({ mode: 'serial' });

test.skip(process.platform !== 'win32', 'Instalator jest dla Windowsa.');

const POBRANE = join(process.env['LOCALAPPDATA'] ?? '', 'strzemie-updater', 'pending');

const TYLE_TRWALABY_INSTALACJA_MS = 15_000;

let serwer: SerwerWydan;

let otwarty: Uruchomiony | null = null;

async function otworz(odpowiedz: 'Pobierz' | 'Nie teraz'): Promise<Uruchomiony> {
  otwarty = await uruchomProgram({ plik: plikZainstalowanego(), dane: katalogPamieciOkna(), env: { ...srodowiskoJakPoDwukliku(), STRZEMIE_W_TLE: '1', STRZEMIE_ODPOWIEDZ: odpowiedz } });

  return otwarty;
}

const gotoweDoZalozenia = (): string[] => globSync('*instalator.exe', { cwd: POBRANE }).filter((nazwa) => !nazwa.startsWith('temp-'));

test.beforeAll(async () => {
  serwer = await wystawWydania();
  await promisify(execFile)(instalatorWydania('starsza'), ['/S']);
});

test.afterEach(async () => {
  await otwarty?.ubij().catch(() => {});
  otwarty = null;
});

test.afterAll(async () => {
  await serwer.zamknij();
  await odinstalujPoCichu();
  await Promise.all([katalogDanych(), katalogPamieciOkna()].map((katalog) => rm(katalog, { recursive: true, force: true, maxRetries: 5 })));
});

test('starsza wersja sama znajduje nowszą i pyta, a bez zgody niczego nie pobiera', async () => {
  const przed = await zainstalowanaWersja();

  const program = await otworz('Nie teraz');

  await zacznijOdBelki(program.okno);
  await wpiszSile(program.okno, '43');
  await expect(program.okno.getByText('Zapisano', { exact: true })).toBeAttached();
  await expect.poll(program.wyjscie).toContain('Jest nowsza wersja Strzemienia');
  await program.zamknij();
  expect(serwer.pobrane()).toEqual(['latest.yml']);
  expect(await zainstalowanaWersja()).toBe(przed);
});

const ODRZUCONE = [
  { co: 'zepsuta', powod: 'sha512 checksum mismatch' },
  { co: 'niepodpisana', powod: 'NotSigned' },
  { co: 'obca', powod: 'Ktoś inny' },
] as const;

for (const { co, powod } of ODRZUCONE) {
  test(`${co} aktualizacja jest odrzucona, a program zostaje w starszej wersji`, async () => {
    const przed = await zainstalowanaWersja();

    serwer.wystaw(co);

    const program = await otworz('Pobierz');

    await expect.poll(program.wyjscie, { timeout: 90_000 }).toContain('Nie udało się pobrać nowszej wersji');
    expect(serwer.pobrane()).toContainEqual(expect.stringMatching(/instalator\.exe$/u));
    expect(program.wyjscie()).toContain(powod);
    expect(gotoweDoZalozenia()).toEqual([]);
    await program.zamknij();
    await setTimeout(TYLE_TRWALABY_INSTALACJA_MS);
    expect(await zainstalowanaWersja()).toBe(przed);
  });
}

test('po zgodzie nowsza wersja zakłada się przy zamknięciu programu, a belka zostaje', async () => {
  const przed = await zainstalowanaWersja();

  serwer.wystaw('nowsza');

  const starsza = await otworz('Pobierz');

  await expect.poll(starsza.wyjscie, { timeout: 90_000 }).toContain('nowsza wersja czeka na zamknięcie programu');
  expect(gotoweDoZalozenia()).toHaveLength(1);
  await starsza.zamknij();
  await expect.poll(() => zainstalowanaWersja().catch(() => przed), { timeout: 90_000 }).not.toBe(przed);

  const nowsza = await otworz('Nie teraz');

  await expect(await otworzObciazenia(nowsza.okno)).toHaveValue(/^43/u);
  await setTimeout(3000);
  expect(nowsza.wyjscie()).not.toContain('Jest nowsza wersja');
  await nowsza.zamknij();
  expect(serwer.numeryInstalacji()).toEqual([]);
});
