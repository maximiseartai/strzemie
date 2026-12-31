import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { mediana } from './podzial-e2e.ts';

const ILE_PRZEBIEGOW = 5;

const WIERSZ_TESTU = /\s([✓-])\s+\d+ \[(\w+)\] › aplikacja\/web\/e2e\/([^:]+):\d+:\d+ › (.+?)(?: \(([\d.]+)(ms|s|m)\))?$/u;

const SEKUND: Readonly<Record<string, number>> = { ms: 0.001, s: 1, m: 60 };

function gh(...argumenty: readonly string[]): string {
  return execFileSync('gh', argumenty, { encoding: 'utf8', maxBuffer: 2 ** 28 });
}

const przebiegi: readonly { readonly databaseId: number }[] = JSON.parse(
  gh('run', 'list', '--workflow=sprawdz.yml', '--branch=main', '--status=success', `--limit=${ILE_PRZEBIEGOW}`, '--json=databaseId'),
);

const zmierzone = new Map<string, Map<string, number[]>>();

for (const { databaseId } of przebiegi) {
  for (const wiersz of gh('run', 'view', String(databaseId), '--log').split('\n')) {
    const [, znak, projekt, plik, tytul, liczba, jednostka] = WIERSZ_TESTU.exec(wiersz) ?? [];

    if (projekt !== undefined) {
      const testy = zmierzone.get(projekt) ?? new Map<string, number[]>();

      const nazwa = `${plik} › ${tytul}`;

      testy.set(nazwa, [...(testy.get(nazwa) ?? []), znak === '-' ? 0 : Number(liczba) * (SEKUND[jednostka ?? ''] ?? Number.NaN)]);
      zmierzone.set(projekt, testy);
    }
  }
}

const czasy = Object.fromEntries(
  [...zmierzone].map(([projekt, testy]) => [
    projekt,
    Object.fromEntries([...testy].toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([nazwa, czasyS]) => [nazwa, Math.round(mediana(czasyS) * 10) / 10])),
  ]),
);

writeFileSync(join(import.meta.dirname, 'czasy-e2e.json'), `${JSON.stringify(czasy, null, 2)}\n`);
console.log([...zmierzone].map(([projekt, testy]) => `${projekt}: ${testy.size} testów`).join(', '), `z ${przebiegi.length} przebiegów.`);
