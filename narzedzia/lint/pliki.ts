import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';

import { wylaczoneKatalogi } from './oxlint.ts';

function plikiGita(...wzory: readonly string[]): string[] {
  return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate', '--', ...wzory], { encoding: 'utf8', maxBuffer: 2 ** 28 })
    .split('\0')
    .filter((plik) => plik !== '' && lstatSync(plik, { throwIfNoEntry: false }) !== undefined);
}

export function plikiRepo(): string[] {
  const wylaczone = wylaczoneKatalogi();

  return plikiGita().filter((plik) => !wylaczone.some((katalog) => plik.startsWith(katalog)));
}

export const umiejetnosciPozaOxlintem = (): string[] => plikiGita('.agents/skills/*/SKILL.md');
