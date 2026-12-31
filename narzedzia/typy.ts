import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, relative } from 'node:path';

import { plikiRepo } from './lint/pliki.ts';
import { ustapEkranowi } from './ustap-ekranowi.ts';

ustapEkranowi();

const TSC = join(import.meta.dirname, '../node_modules/.bin/tsc');

const PAMIEC_POPRZEDNIEGO_SPRAWDZENIA = join(import.meta.dirname, '../.tmp/typy');

const POMIN_BEZ_ZALEZNOSCI = process.argv.includes('--pomin-bez-zaleznosci');

const pliki = plikiRepo();

const bezZaleznosci = pliki.flatMap((plik) => (plik.endsWith('/package-lock.json') && !existsSync(join(dirname(plik), 'node_modules')) ? [dirname(plik)] : []));

const nieDaSieSprawdzic = (plik: string): boolean => bezZaleznosci.some((katalog) => plik.startsWith(`${katalog}/`));

const projekty = pliki.flatMap((plik) => (plik.endsWith('tsconfig.json') && !nieDaSieSprawdzic(plik) ? [dirname(plik)] : []));

const sprawdzone = new Set<string>();

const bledy: string[] = [];

const kolejka = [...projekty];

async function sprawdzajPoKolei(): Promise<void> {
  for (let projekt = kolejka.shift(); projekt !== undefined; projekt = kolejka.shift()) {
    const pamiec = join(PAMIEC_POPRZEDNIEGO_SPRAWDZENIA, `${projekt.replaceAll('/', '-')}.tsbuildinfo`);
    const argumenty = ['-p', projekt, '--listFiles', '--pretty', 'false', '--incremental', '--tsBuildInfoFile', pamiec];

    const { nieudane, wydruk } = await new Promise<{ readonly nieudane: boolean; readonly wydruk: string }>((gotowe) => {
      execFile(TSC, argumenty, { maxBuffer: 2 ** 28 }, (blad, stdout, stderr) => {
        gotowe({ nieudane: blad !== null, wydruk: `${stdout}${stderr}` });
      });
    });

    const wiersze = wydruk.split('\n');

    for (const wiersz of wiersze) {
      sprawdzone.add(relative(process.cwd(), wiersz));
    }

    if (nieudane) {
      bledy.push(...wiersze.filter((wiersz) => wiersz !== '' && !existsSync(wiersz)));
    }
  }
}

await Promise.all(Array.from({ length: Math.max(2, Math.floor(availableParallelism() / 2)) }, sprawdzajPoKolei));

const pozaKontrola = pliki.filter((plik) => /\.[cm]?tsx?$/u.test(plik) && !sprawdzone.has(plik) && !nieDaSieSprawdzic(plik));

bledy.push(...pozaKontrola.map((plik) => `${plik}: poza kontrolą typów. Dopisz go do tsconfig.json w swoim pakiecie.`));

for (const katalog of bezZaleznosci) {
  const opis = `${katalog} nie ma zależności, więc jego typy nie są sprawdzone. Uruchom: npm ci --prefix ${katalog}`;

  if (POMIN_BEZ_ZALEZNOSCI) {
    console.log(`${opis}, albo zostaw to GitHubowi.`);
  } else {
    bledy.push(opis);
  }
}

if (bledy.length > 0) {
  console.error(bledy.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Typy: ${projekty.length} projektów, ${sprawdzone.size} plików z bibliotekami.`);
}
