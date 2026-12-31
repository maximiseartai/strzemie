import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';

import { wylaczoneKatalogi } from './oxlint.ts';

export function plikiRepo(): string[] {
  const wylaczone = wylaczoneKatalogi();

  return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate'], { encoding: 'utf8', maxBuffer: 2 ** 28 })
    .split('\0')
    .filter((plik) => plik !== '' && !wylaczone.some((katalog) => plik.startsWith(katalog)) && lstatSync(plik, { throwIfNoEntry: false }) !== undefined);
}
