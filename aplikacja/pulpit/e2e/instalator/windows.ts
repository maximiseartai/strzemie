import { execFile } from 'node:child_process';
import { existsSync, globSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

import { expect } from '@playwright/test';

const PACZKI = resolve(import.meta.dirname, '../../paczki');

export type Wydanie = 'starsze' | 'obecne';

const KATALOG_WYDANIA: Readonly<Record<Wydanie, string>> = { obecne: PACZKI, starsze: join(PACZKI, 'starsze') };

const uruchom = promisify(execFile);

export async function powershell(polecenie: string): Promise<string> {
  const { stdout } = await uruchom('powershell', ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding = [Text.Encoding]::UTF8; ${polecenie}`]);

  return stdout.trim();
}

export function plikInstalatora(wydanie: Wydanie): string {
  const [plik] = globSync('*instalator.exe', { cwd: KATALOG_WYDANIA[wydanie] });

  if (plik === undefined) {
    throw new Error(`Nie ma instalatora w ${KATALOG_WYDANIA[wydanie]}.`);
  }

  return join(KATALOG_WYDANIA[wydanie], plik);
}

export const katalogDanych = (): string => join(process.env['USERPROFILE'] ?? '', 'Strzemie');

export const katalogPamieciOkna = (): string => join(process.env['APPDATA'] ?? '', 'Strzemie');

export const plikZainstalowanego = (): string => join(process.env['LOCALAPPDATA'] ?? '', 'Programs', 'strzemie', 'Strzemie.exe');

export async function zainstalujPoCichu(wydanie: Wydanie): Promise<void> {
  await uruchom(plikInstalatora(wydanie), ['/S']);
  expect(existsSync(plikZainstalowanego()), 'program po instalacji').toBe(true);
}

export async function odinstalujPoCichu(): Promise<void> {
  await uruchom(join(dirname(plikZainstalowanego()), 'Uninstall Strzemie.exe'), ['/S']);
  await expect.poll(() => existsSync(dirname(plikZainstalowanego())), { message: 'katalog programu po odinstalowaniu', timeout: 60_000 }).toBe(false);
}

export const zainstalowanaWersja = (): Promise<string> => powershell(`(Get-Item '${plikZainstalowanego()}').VersionInfo.ProductVersion`);

export async function sladyInstalacji(): Promise<Readonly<Record<string, boolean>>> {
  const wynik = await powershell(`
    $powloka = [Environment]
    $wpis = Get-ChildItem 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall' -ErrorAction SilentlyContinue | Where-Object { $_.GetValue('DisplayName') -like 'Strzemi*' }
    @{
      'skrót na pulpicie' = Test-Path (Join-Path $powloka::GetFolderPath('Desktop') 'Strzemię.lnk')
      'skrót w menu Start' = Test-Path (Join-Path $powloka::GetFolderPath('Programs') 'Strzemię.lnk')
      'pozycja w Aplikacjach' = [bool]$wpis
      'linki strzemie://' = Test-Path 'HKCU:\\Software\\Classes\\strzemie\\shell\\open\\command'
      'Otwórz za pomocą' = Test-Path 'HKCU:\\Software\\Classes\\Strzemie.Projekt\\shell\\open\\command'
    } | ConvertTo-Json -Compress
  `);

  const slady: Readonly<Record<string, boolean>> = JSON.parse(wynik);

  return slady;
}
