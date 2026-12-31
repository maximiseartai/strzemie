import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';

import { GITHUB } from '../ci/github.ts';
import { KATALOG_WYNIKOW, przerwijWszystko, uruchomBramke } from './bramka.ts';
import { SPRAWDZENIA, WYMAGANE } from './sprawdzenia.ts';
import { sprawdzNaGitHubie } from './zdalna.ts';

const OGON_WIERSZY = 60;

const { positionals: wybrane, values } = parseArgs({ allowPositionals: true, options: { czesc: { type: 'string' } } });

const naZywo = wybrane.length === 1;

const nieznane = wybrane.filter((id) => !SPRAWDZENIA.some((sprawdzenie) => sprawdzenie.id === id));

if (nieznane.length > 0) {
  console.error(`Nie ma sprawdzenia: ${nieznane.join(', ')}. Są: ${SPRAWDZENIA.map(({ id }) => id).join(', ')}.`);
  process.exit(2);
}

for (const sygnal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(sygnal, () => {
    przerwijWszystko();
    console.error('\nBramka przerwana, więc wynik jest negatywny.');
    process.exit(1);
  });
}

const { sha, wynik, pelna, powody, ostrzezenia, sprawdzenia } = await uruchomBramke(
  {
    katalog: process.cwd(),
    sprawdzenia: SPRAWDZENIA,
    wymagane: WYMAGANE,
    wybrane,
    czesc: values.czesc === undefined ? undefined : Number(values.czesc),
    naZywo,
    zdalnie: (commit, zdalne) => sprawdzNaGitHubie(GITHUB, commit, zdalne),
    limitRdzeni: Math.max(4, Math.floor(availableParallelism() / 2)),
  },
  ({ id, wynik: jeden, dowod, czasS, dziennik }) => {
    console.log(`${jeden} ${id}, ${czasS} s, ${dowod}`);

    if (jeden === 'FAIL' && !naZywo) {
      console.log(readFileSync(dziennik, 'utf8').split('\n').slice(-OGON_WIERSZY).join('\n'));
    }
  },
);

console.log(`\nBramka ${pelna ? 'pełna' : 'częściowa'}, commit ${sha}`);

for (const { id, gdzie, wynik: jeden, dowod, czasS, obciazenie } of sprawdzenia) {
  console.log(`  ${jeden}  ${id.padEnd(12)}${gdzie.padEnd(13)}${`${czasS} s`.padStart(7)}  ${dowod}${obciazenie > availableParallelism() ? `. Komputer był zajęty: ${obciazenie} zadań na ${availableParallelism()} rdzeni` : ''}`);
}

for (const wiersz of [...ostrzezenia, ...powody]) {
  console.log(`  ${wiersz}`);
}

console.log(`${wynik}. Wynik i dzienniki: ${KATALOG_WYNIKOW}/${sha}`);

process.exitCode = wynik === 'PASS' ? 0 : 1;
