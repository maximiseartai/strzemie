import { execFile, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { parseArgs, promisify, stripVTControlCharacters } from 'node:util';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { commitZPlikiem, git, niezapisane } from '../proba/galaz.ts';
import { coPadlo, DOMYSLNE, GALAZ, ktoreZadanie, nieznane, PLIK_PRZEBIEGU, przebiegNaZadanie, zadaniaBramki, zModelami } from './przebieg.ts';
import { wybierz, WSZYSTKO, type Wybor } from './wybor.ts';
import { PLIK_E2E } from './zakres.ts';
import { zalicz } from './zaliczone.ts';

const KORZEN = join(import.meta.dirname, '../..');

const CO_ILE_PYTAC_MS = 15_000;

const CZEKAJ_NA_POCZATEK_MS = 120_000;

const NAJDLUZEJ_PRZEPUSZCZAJ_BRAMKE_MS = 400_000;

const zPrzebiegi = z.object({ workflow_runs: z.array(z.object({ id: z.number(), status: z.string(), html_url: z.string(), path: z.string() })) });

const zZadania = z.object({ jobs: z.array(z.object({ id: z.number(), name: z.string(), status: z.string(), conclusion: z.string().nullable() })) });

async function zapytaj(...argumenty: readonly string[]): Promise<string> {
  for (;;) {
    try {
      return (await promisify(execFile)('gh', ['api', ...argumenty], { maxBuffer: 2 ** 28 })).stdout;
    } catch (blad) {
      if (!String(blad).includes('rate limit')) throw blad;
      console.log('GitHub chwilowo nie przyjmuje pytań, bo było ich za dużo. Liczy dalej, a ja zapytam za minutę.');
      await setTimeout(60_000);
    }
  }
}

async function gh<Schemat extends z.ZodType>(schemat: Schemat, sciezka: string): Promise<z.output<Schemat>> {
  const w = odczytajJson(schemat, await zapytaj(`repos/{owner}/{repo}/actions/${sciezka}`));

  if (!w.ok) throw new Error(`GitHub odpowiedział inaczej niż zwykle: ${w.powod}`);

  return w.dane;
}

async function bramkaCzekaNaMaszyny(): Promise<boolean> {
  const { workflow_runs: przebiegi } = await gh(zPrzebiegi, 'runs?branch=kolejka/kandydat&per_page=1');
  const [bramka] = przebiegi;

  if (!bramka || bramka.status === 'completed') return false;

  return (await gh(zZadania, `runs/${bramka.id}/jobs?per_page=100`)).jobs.some(({ status }) => status === 'queued');
}

async function przepuscBramke(): Promise<void> {
  const start = performance.now();

  while (performance.now() - start < NAJDLUZEJ_PRZEPUSZCZAJ_BRAMKE_MS && (await bramkaCzekaNaMaszyny().catch(() => false))) {
    console.log('Na maszyny czeka bramka przed main, więc idzie pierwsza. Zaczynam zaraz po niej.');
    await setTimeout(CO_ILE_PYTAC_MS);
  }
}

async function poczekaj(sha: string): Promise<{ readonly id: number; readonly html_url: string }> {
  const start = performance.now();
  let pokazany = false;

  for (;;) {
    const przebieg = (await gh(zPrzebiegi, `runs?head_sha=${sha}&event=push`).catch(() => null))?.workflow_runs.find(({ path }) => path.startsWith(PLIK_PRZEBIEGU));

    if (przebieg?.status === 'completed') return przebieg;

    if (przebieg && !pokazany) console.log(`Liczy GitHub: ${przebieg.html_url}`);
    pokazany ||= przebieg !== undefined;

    if (!przebieg && performance.now() - start > CZEKAJ_NA_POCZATEK_MS) throw new Error('GitHub nie zaczął liczyć.');
    await setTimeout(CO_ILE_PYTAC_MS);
  }
}

function cosPrywatnego(sha: string): string[] {
  const { stdout } = spawnSync('git', ['config', 'strzemie.prywatne'], { cwd: KORZEN, encoding: 'utf8' });
  const wzor = new RegExp([String.raw`/Users/\w`, stdout.trim()].filter(Boolean).join('|'), 'u');

  return git(KORZEN, ['diff', `origin/main...${sha}`]).split('\n').filter((wiersz) => wiersz.startsWith('+') && wzor.test(wiersz));
}

const { positionals, values } = parseArgs({ allowPositionals: true, options: { 'z-niezapisanymi': { type: 'boolean', default: false }, wszystko: { type: 'boolean', default: false } } });

const podanePliki = positionals.filter((slowo) => slowo.endsWith('.test.ts'));

const podaneZadania = positionals.filter((slowo) => !podanePliki.includes(slowo));

const zPlikow = [...new Set(podanePliki.map((plik) => (PLIK_E2E.test(plik) ? 'przegladarka' : 'testy')))];

const zadania = zModelami([podaneZadania, zPlikow, DOMYSLNE].find((lista) => lista.length > 0) ?? DOMYSLNE);

const brudne = values['z-niezapisanymi'] ? [] : niezapisane(KORZEN);

if (brudne.length > 0) {
  console.error(`Na GitHuba idzie ostatni commit, a te zmiany nie są zapisane:\n${brudne.join('\n')}\nZapisz je albo dodaj --z-niezapisanymi.`);
  process.exit(1);
}

const sprawdz = readFileSync(join(KORZEN, '.github/workflows/sprawdz.yml'), 'utf8');

const obce = nieznane(sprawdz, zadania);

if (obce !== undefined) {
  console.error(obce);
  process.exit(1);
}

const wybrane = new Map<string, Wybor>(await Promise.all(zadania.map(async (zadanie) => {
  const czesciCalosci = zadaniaBramki(sprawdz)[zadanie]?.strategy?.matrix.czesc?.length ?? 1;

  return [zadanie, values.wszystko ? { zakres: WSZYSTKO } : await wybierz(KORZEN, { zadanie, czesciCalosci, podanePliki })] as const;
})));

for (const [zadanie, { zakres, wycinek }] of wybrane) {
  const ile = wycinek === undefined ? zakres.ile : `${wycinek.pliki.length} plików na ${wycinek.czesci} maszynach`;

  console.log(`${zadanie}: ${ile}, bo ${zakres.dlaczego}.`);
}

const doPuszczenia = [...wybrane].flatMap(([zadanie, { zakres }]) => (zakres.ile === 'nic' ? [] : [zadanie]));

function zaliczPo(padle: readonly (string | undefined)[]): void {
  if (values['z-niezapisanymi'] || podanePliki.length > 0) return;

  for (const zadanie of zadania) if (!padle.includes(zadanie)) zalicz({ repo: KORZEN, zadanie }, git(KORZEN, ['rev-parse', 'HEAD']));
}

const opisCalosci = `${zadania.join(', ')}${values.wszystko ? '' : ', tylko to, czego dotyka zmiana. Cały zestaw liczy bramka albo --wszystko'}`;

if (doPuszczenia.length === 0) {
  zaliczPo([]);
  console.log(`Zdalnie: PASS, ${opisCalosci}.`);
  process.exit(0);
}

const wycinki = new Map([...wybrane].flatMap(([zadanie, { wycinek }]) => (wycinek === undefined ? [] : [[zadanie, wycinek] as const])));

const sha = commitZPlikiem(KORZEN, { sciezka: PLIK_PRZEBIEGU, tresc: przebiegNaZadanie(sprawdz, doPuszczenia, wycinki), opis: `zdalnie: ${doPuszczenia.join(' ')}` }, values['z-niezapisanymi']);

const prywatne = cosPrywatnego(sha);

if (prywatne.length > 0) {
  console.error(`Repo jest publiczne, a w zmianie jest coś prywatnego:\n${prywatne.slice(0, 5).join('\n')}`);
  process.exit(1);
}

const galaz = `${GALAZ}${sha.slice(0, 12)}`;

const skasujGalaz = (): void => void spawnSync('git', ['push', '--quiet', 'origin', '--delete', galaz], { cwd: KORZEN, stdio: 'ignore' });

for (const sygnal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.once(sygnal, () => {
    skasujGalaz();
    process.exit(1);
  });
}

await przepuscBramke();

git(KORZEN, ['push', '--quiet', 'origin', `${sha}:refs/heads/${galaz}`]);

try {
  const { id } = await poczekaj(sha);
  const padly = (await gh(zZadania, `runs/${id}/jobs?per_page=100`)).jobs.filter(({ conclusion }) => conclusion !== 'success');

  const opisy = await Promise.all(padly.map(async ({ id: zadanie, name }) => {
    const dziennik = await zapytaj('--allow-escape-sequences', `repos/{owner}/{repo}/actions/jobs/${zadanie}/logs`);

    return [name, ...coPadlo(stripVTControlCharacters(dziennik)).map((wiersz) => `  ${wiersz}`)].join('\n');
  }));

  for (const opis of opisy) console.error(opis);
  zaliczPo(padly.map(({ name }) => ktoreZadanie(sprawdz, name)));
  console.log(padly.length === 0 ? `Zdalnie: PASS, ${opisCalosci}.` : `Zdalnie: FAIL, zadań ${padly.length}. Cały zapis: gh run view ${id} --log-failed`);
  process.exitCode = padly.length === 0 ? 0 : 1;
} finally {
  skasujGalaz();
}
