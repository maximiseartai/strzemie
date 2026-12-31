import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import type { WynikBramki } from '../bramka/bramka.ts';
import { GITHUB } from '../ci/github.ts';
import { otworzMagazyn } from './dziennik.ts';
import { git, sprobujGita } from './drzewo.ts';
import { czekajace, przejdz, raport, uzgodnijZMain, wycofaj, zglos, type Otoczenie } from './kolejka.ts';
import { idzieSama, wybierzPaczke, type WynikProby } from './paczka.ts';

const UZYCIE = `Kolejka do main w trybie cienia. Mówi, co by zrobiła, i nie zmienia main.

  npm run kolejka -- zglos <gałąź>...                         dopisuje gałęzie na koniec
  npm run kolejka -- wycofaj <gałąź>
  npm run kolejka -- stan                                     co czeka i co pójdzie w następnej paczce
  npm run kolejka -- przejdz                                  buduje kandydata i sprawdza go, gdy GitHub już go zna
  npm run kolejka -- przejdz --wypychaj-kandydata             sama wypycha go na origin/kolejka/kandydat
  npm run kolejka -- znalezione <commit albo gałąź> --opis "…" --blokada "typ, reguła albo test"
  npm run kolejka -- raport`;

const GALAZ_KANDYDATA = 'kolejka/kandydat';

const CO_ILE_PYTAC_MS = 15_000;

const {
  positionals: [polecenie = '', ...nazwy],
  values,
} = parseArgs({
  allowPositionals: true,
  options: {
    'wypychaj-kandydata': { type: 'boolean', default: false },
    drzewo: { type: 'string' },
    opis: { type: 'string', default: '' },
    blokada: { type: 'string', default: '' },
  },
});

const wspolny = resolve(git('.', 'rev-parse', '--git-common-dir'));

const repo = dirname(wspolny);

const drzewo = values.drzewo ?? `${repo}-kolejka`;

function npm(katalog: string, ...argumenty: readonly string[]): string | undefined {
  const { status, stdout, stderr } = spawnSync('npm', argumenty, { cwd: katalog, encoding: 'utf8', maxBuffer: 2 ** 28 });

  return status === 0 ? undefined : `npm ${argumenty.join(' ')}: ${`${stdout}${stderr}`.trim().split('\n').slice(-6).join(' ')}`;
}

function doinstaluj(pakiet: string): string | undefined {
  const potrzebne = join(drzewo, pakiet, 'package-lock.json');

  const zainstalowane = join(drzewo, pakiet, 'node_modules/.zainstalowane-z');

  if (existsSync(zainstalowane) && readFileSync(zainstalowane, 'utf8') === readFileSync(potrzebne, 'utf8')) {
    return undefined;
  }

  const blad = npm(join(drzewo, pakiet), 'ci');

  if (blad === undefined) {
    copyFileSync(potrzebne, zainstalowane);
  }

  return blad;
}

function odtworzDlug(): string | undefined {
  return doinstaluj('.') ?? doinstaluj('aplikacja/pulpit') ?? npm(drzewo, 'run', 'lint:dlug');
}

async function wypchnijKandydata(sha: string): Promise<void> {
  while ((await GITHUB.przebiegi('branch=main')).some(({ status }) => status !== 'completed')) {
    console.log('Czekam, aż skończy się przebieg na main, bo razem przekroczyłyby 20 zadań.');
    await setTimeout(CO_ILE_PYTAC_MS);
  }

  git(drzewo, 'push', '--force', 'origin', `${sha}:refs/heads/${GALAZ_KANDYDATA}`);
}

async function sprawdz(sha: string): Promise<WynikProby> {
  if ((await GITHUB.przebiegi(`head_sha=${sha}`)).length === 0) {
    if (!values['wypychaj-kandydata']) {
      throw new Error(`Kandydat czeka na GitHuba. Wypchnij go i powtórz: git push --force origin ${sha}:refs/heads/${GALAZ_KANDYDATA}`);
    }

    await wypchnijKandydata(sha);
  }

  spawnSync('npm', ['run', 'bramka'], { cwd: drzewo, stdio: 'inherit' });

  const plik = join(drzewo, '.bramka', sha, 'wynik.json');

  if (!existsSync(plik)) {
    return { przeszla: false, powody: ['Bramka nie zostawiła wyniku.'] };
  }

  const { wynik, pelna, sha: sprawdzony, powody }: WynikBramki = JSON.parse(readFileSync(plik, 'utf8'));

  return { przeszla: wynik === 'PASS' && pelna && sprawdzony === sha, powody };
}

const otoczenie: Otoczenie = {
  repo,
  drzewo,
  main: 'origin/main',
  magazyn: otworzMagazyn(join(wspolny, 'kolejka')),
  odtworzDlug,
  sprawdz,
  powiedz: (wiersz) => {
    console.log(wiersz);
  },
};

function stan(): void {
  uzgodnijZMain(otoczenie);

  const czekaja = czekajace(otoczenie);

  const paczka = wybierzPaczke(czekaja);

  for (const zmiana of czekaja) {
    console.log(`  ${paczka.includes(zmiana) ? '→' : ' '} ${zmiana.galaz} ${zmiana.sha.slice(0, 8)}, ${zmiana.pliki.length} plików${idzieSama(zmiana) ? ', sama' : ''}`);
  }

  console.log(`Czeka ${czekaja.length} z ${otoczenie.magazyn.zgloszenia().length} zgłoszonych. Strzałka: następna paczka.`);
}

try {
  sprobujGita(repo, ['fetch', '--quiet', 'origin']);

  if (polecenie === 'zglos' && nazwy.length > 0) {
    zglos(otoczenie, nazwy);
    stan();
  } else if (polecenie === 'wycofaj' && nazwy[0] !== undefined) {
    wycofaj(otoczenie, nazwy[0]);
  } else if (polecenie === 'stan') {
    stan();
  } else if (polecenie === 'przejdz') {
    await przejdz(otoczenie);
  } else if (polecenie === 'znalezione' && nazwy[0] !== undefined && values.opis !== '') {
    otoczenie.magazyn.dopisz({ co: 'znalezione-potem', gdzie: nazwy[0], opis: values.opis, blokada: values.blokada });
  } else if (polecenie === 'raport') {
    uzgodnijZMain(otoczenie);
    console.log(raport(otoczenie.magazyn.wpisy()).join('\n'));
  } else {
    console.log(UZYCIE);
    process.exitCode = 2;
  }
} catch (blad) {
  console.error(blad instanceof Error ? blad.message : String(blad));
  process.exitCode = 1;
}
