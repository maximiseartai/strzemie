/** Gdzie leży zbudowany program i jego kopia do testów. */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PULPIT = resolve(import.meta.dirname, '..');
const mac = process.platform === 'darwin';

/** Rozpakowany program dla tego komputera, bez instalatora. */
export function katalogProgramu(): string {
  const wzor = mac ? (process.arch === 'arm64' ? 'mac-arm64' : 'mac') : process.platform === 'win32' ? 'win-unpacked' : 'linux-unpacked';
  const katalog = join(PULPIT, 'paczki', wzor);
  if (!existsSync(katalog)) throw new Error(`Nie ma ${katalog}. Najpierw: npm run spakuj`);
  return katalog;
}

export const KOPIA = join(PULPIT, '.tmp', 'kopia');

export function plikProgramu(katalog: string): string {
  if (process.platform === 'win32') return join(katalog, 'Strzemie.exe');
  return join(katalog, mac ? 'Strzemie.app/Contents/MacOS/Strzemie' : 'strzemie');
}

export const plikAsar = (katalog: string): string => join(katalog, mac ? 'Strzemie.app/Contents/Resources/app.asar' : 'resources/app.asar');
