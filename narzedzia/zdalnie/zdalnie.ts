import { execFile, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { parseArgs, promisify, stripVTControlCharacters } from 'node:util';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { pytaj, pytajCierpliwie } from '../ci/pytaj.ts';
import { commitZPlikiem, git, niezapisane } from '../proba/galaz.ts';
import { coPadlo, DOMYSLNE, GALAZ, PLIK_PRZEBIEGU, przebiegNaZadanie, zModelami } from './przebieg.ts';

const KORZEN = join(import.meta.dirname, '../..');

const CO_ILE_PYTAC_MS = 10_000;

const CZEKAJ_NA_POCZATEK_MS = 120_000;

const CZEKAJ_NA_KONIEC_MS = 90 * 60_000;

const NAJDLUZEJ_PRZEPUSZCZAJ_BRAMKE_MS = 400_000;

const zPrzebiegi = z.object({ workflow_runs: z.array(z.object({ id: z.number(), status: z.string(), html_url: z.string(), path: z.string() })) });

const zZadania = z.object({ jobs: z.array(z.object({ id: z.number(), name: z.string(), status: z.string(), conclusion: z.string().nullable() })) });

async function gh<Schemat extends z.ZodType>(schemat: Schemat, sciezka: string, droga = pytajCierpliwie): Promise<z.output<Schemat>> {
  const w = odczytajJson(schemat, await droga(sciezka));

  if (!w.ok) throw new Error(`GitHub odpowiedział inaczej niż zwykle: ${w.powod}`);

  return w.dane;
}

async function bramkaCzekaNaMaszyny(): Promise<boolean> {
  const { workflow_runs: przebiegi } = await gh(zPrzebiegi, 'runs?branch=kolejka/kandydat&per_page=1', pytaj);
  const [bramka] = przebiegi;

  if (!bramka || bramka.status === 'completed') return false;

  return (await gh(zZadania, `runs/${bramka.id}/jobs?per_page=100`, pytaj)).jobs.some(({ status }) => status === 'queued');
}

async function przepuscBramke(): Promise<void> {
  const start = performance.now();

  while (performance.now() - start < NAJDLUZEJ_PRZEPUSZCZAJ_BRAMKE_MS && (await bramkaCzekaNaMaszyny().catch(() => false))) {
    console.log('Na maszyny czeka bramka przed main, więc idzie pierwsza. Zaczynam zaraz po niej.');
    await setTimeout(CO_ILE_PYTAC_MS * 3);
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

    if (!przebieg && performance.now() - start > (pokazany ? CZEKAJ_NA_KONIEC_MS : CZEKAJ_NA_POCZATEK_MS)) throw new Error(pokazany ? 'GitHub przestał odpowiadać na pytania o ten przebieg.' : 'GitHub nie zaczął liczyć.');
    await setTimeout(CO_ILE_PYTAC_MS);
  }
}

function cosPrywatnego(sha: string): string[] {
  const { stdout } = spawnSync('git', ['config', 'strzemie.prywatne'], { cwd: KORZEN, encoding: 'utf8' });
  const wzor = new RegExp([String.raw`/Users/\w`, stdout.trim()].filter(Boolean).join('|'), 'u');

  return git(KORZEN, ['diff', `origin/main...${sha}`]).split('\n').filter((wiersz) => wiersz.startsWith('+') && wzor.test(wiersz));
}

const { positionals, values } = parseArgs({ allowPositionals: true, options: { 'z-niezapisanymi': { type: 'boolean', default: false } } });

const zadania = zModelami(positionals.length === 0 ? DOMYSLNE : positionals);

const brudne = values['z-niezapisanymi'] ? [] : niezapisane(KORZEN);

if (brudne.length > 0) {
  console.error(`Na GitHuba idzie ostatni commit, a te zmiany nie są zapisane:\n${brudne.join('\n')}\nZapisz je albo dodaj --z-niezapisanymi.`);
  process.exit(1);
}

const sha = commitZPlikiem(KORZEN, { sciezka: PLIK_PRZEBIEGU, tresc: przebiegNaZadanie(readFileSync(join(KORZEN, '.github/workflows/sprawdz.yml'), 'utf8'), zadania), opis: `zdalnie: ${zadania.join(' ')}` }, values['z-niezapisanymi']);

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
    const { stdout } = await promisify(execFile)('gh', ['api', '--allow-escape-sequences', `repos/{owner}/{repo}/actions/jobs/${zadanie}/logs`], { maxBuffer: 2 ** 28 });

    return [name, ...coPadlo(stripVTControlCharacters(stdout)).map((wiersz) => `  ${wiersz}`)].join('\n');
  }));

  for (const opis of opisy) console.error(opis);
  console.log(padly.length === 0 ? `Zdalnie: PASS, ${zadania.join(', ')}.` : `Zdalnie: FAIL, zadań ${padly.length}. Cały zapis: gh run view ${id} --log-failed`);
  process.exitCode = padly.length === 0 ? 0 : 1;
} finally {
  skasujGalaz();
}
