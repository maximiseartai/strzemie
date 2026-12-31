import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { GITHUB } from './github.ts';
import { mediana } from './podzial-e2e.ts';

const ILE_PRZEBIEGOW = 5;

const WIERSZ_TESTU = /\s([✓-])\s+\d+ \[(\w+)\] › aplikacja\/web\/e2e\/([^:]+):\d+:\d+ › (.+?)(?: \(([\d.]+)(ms|s|m)\))?$/u;

const SEKUND = new Map([
  ['ms', 0.001],
  ['s', 1],
  ['m', 60],
]);

const zakonczone = (await GITHUB.przebiegi('status=completed')).filter(({ conclusion, head_branch: galaz }) => galaz !== 'main' && (conclusion === 'success' || conclusion === 'failure')).slice(0, ILE_PRZEBIEGOW);

const dzienniki = await Promise.all(
  zakonczone.map(async ({ id }) => (await promisify(execFile)('gh', ['run', 'view', String(id), '--log'], { maxBuffer: 2 ** 28 })).stdout),
);

const zmierzone = new Map<string, Map<string, number[]>>();

for (const dziennik of dzienniki) {
  for (const wiersz of dziennik.split('\n')) {
    const [, znak, projekt, plik, tytul, liczba, jednostka] = WIERSZ_TESTU.exec(wiersz) ?? [];

    if (projekt !== undefined) {
      const testy = zmierzone.get(projekt) ?? new Map<string, number[]>();

      const nazwa = `${plik} › ${tytul}`;

      testy.set(nazwa, [...(testy.get(nazwa) ?? []), znak === '-' ? 0 : Number(liczba) * (SEKUND.get(jednostka ?? '') ?? Number.NaN)]);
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

console.log([...zmierzone].map(([projekt, testy]) => `${projekt}: ${testy.size} testów`).join(', '), `z ${zakonczone.length} przebiegów.`);
