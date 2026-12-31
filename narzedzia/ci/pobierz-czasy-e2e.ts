import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { testyZDziennika } from './dziennik-e2e.ts';
import { GITHUB } from './github.ts';
import { mediana } from './podzial-e2e.ts';

const ILE_PRZEBIEGOW = 5;

const zakonczone = (await GITHUB.przebiegi('status=completed')).filter(({ conclusion, head_branch: galaz }) => galaz !== 'main' && !galaz.startsWith('proba/') && (conclusion === 'success' || conclusion === 'failure')).slice(0, ILE_PRZEBIEGOW);

const dzienniki = await Promise.all(zakonczone.map(({ id }) => GITHUB.dziennik(id)));

const zmierzone = new Map<string, Map<string, number[]>>();

for (const { znak, projekt, nazwa, czasS } of dzienniki.flatMap(testyZDziennika)) {
  if (znak !== '✘') {
    const testy = zmierzone.get(projekt) ?? new Map<string, number[]>();

    testy.set(nazwa, [...(testy.get(nazwa) ?? []), czasS]);
    zmierzone.set(projekt, testy);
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
