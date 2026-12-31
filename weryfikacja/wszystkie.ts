import { spawn } from 'node:child_process';
import { globSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';

import { CZASY, wierszCzasu } from '../narzedzia/ci/czasy.ts';
import { mojaCzesc, wczytajCzesc, zCzasem } from '../narzedzia/ci/podzial.ts';

export const POROWNAN_NARAZ_NA_GITHUBIE = 2;

function uruchom(plik: string): Promise<number> {
  const poczatek = performance.now();

  const proces = spawn(process.execPath, ['--import', 'tsx', join(import.meta.dirname, plik)], { cwd: join(import.meta.dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'] });

  let tekst = '';

  for (const strumien of [proces.stdout, proces.stderr]) {
    strumien.setEncoding('utf8').on('data', (kawalek: string) => {
      tekst += kawalek;
    });
  }

  return new Promise((gotowe) => {
    proces.on('close', (kod) => {
      console.log(`\n=== ${plik}${kod === 0 ? '' : `, KOD ${kod}`}\n${tekst.trimEnd()}\n${wierszCzasu('porownania', plik, (performance.now() - poczatek) / 1000)}`);
      gotowe(kod ?? 1);
    });
  });
}

if (import.meta.main) {
  const wszystkie = globSync('{,*/}porownaj*.ts', { cwd: import.meta.dirname }).toSorted();

  const kolejka = mojaCzesc(zCzasem(wszystkie, CZASY.porownania), wczytajCzesc(process.argv[2] ?? '1/1'), POROWNAN_NARAZ_NA_GITHUBIE);

  const kody: number[] = [];

  await Promise.all(
    Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 2)) }, async () => {
      for (let plik = kolejka.shift(); plik !== undefined; plik = kolejka.shift()) {
        kody.push(await uruchom(plik));
      }
    }),
  );

  process.exitCode = Math.max(...kody);
}
