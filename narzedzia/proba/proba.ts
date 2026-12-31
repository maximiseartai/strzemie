import { execFile, spawnSync } from 'node:child_process';
import { globSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { parseArgs, promisify } from 'node:util';

import { przebiegProby, type Przebieg } from '../ci/github.ts';
import { git, niezapisane, zapiszProbe } from './galaz.ts';
import { PLIK_WYNIKU, podsumuj, rozdziel, type PlanProby, type WynikMaszyny } from './plan.ts';

const UZYCIE = `Puszcza jeden test wiele razy na maszynach GitHuba i mówi, ile razy przeszedł.

  npm run proba -- <plik testu>[:wiersz] [--ile 40] [--projekt chromium|telefon|webkit] [--maszyn 8] [--z-niezapisanymi]`;

const NAJWYZEJ_MACOW_NARAZ = 5;

const CO_ILE_PYTAC_MS = 10_000;

const CZEKAJ_NA_POCZATEK_MS = 120_000;

const {
  positionals: [test],
  values,
} = parseArgs({
  allowPositionals: true,
  options: {
    ile: { type: 'string', default: '40' },
    projekt: { type: 'string', default: 'chromium' },
    maszyn: { type: 'string', default: '8' },
    'z-niezapisanymi': { type: 'boolean', default: false },
  },
});

const ile = Number(values.ile);

const maszyn = Math.min(Number(values.maszyn), values.projekt === 'webkit' ? NAJWYZEJ_MACOW_NARAZ : Number.POSITIVE_INFINITY);

if (test === undefined || !Number.isInteger(ile) || ile < 1 || !Number.isInteger(maszyn) || maszyn < 1) {
  console.log(UZYCIE);
  process.exit(2);
}

function ileTestow(wybrany: string): number {
  const { stdout } = spawnSync(join(import.meta.dirname, '../../node_modules/.bin/playwright'), ['test', '--list', wybrany, `--project=${values.projekt}`], { encoding: 'utf8' });

  return Number(/^Total: (\d+) tests? in/mu.exec(stdout)?.[1] ?? 0);
}

async function poczekaj(sha: string): Promise<Przebieg> {
  const start = performance.now();

  for (;;) {
    const przebieg = await przebiegProby(sha).catch(() => undefined);

    if (przebieg?.status === 'completed') {
      return przebieg;
    }

    if (przebieg === undefined && performance.now() - start > CZEKAJ_NA_POCZATEK_MS) {
      throw new Error('GitHub nie zaczął próby. Sprawdź, czy na tej gałęzi jest .github/workflows/proba.yml.');
    }

    await setTimeout(CO_ILE_PYTAC_MS);
  }
}

function sprzatnij(galaz: string): void {
  spawnSync('git', ['push', '--quiet', 'origin', '--delete', galaz], { stdio: 'inherit' });
}

async function przerwij(galaz: string, sha: string): Promise<void> {
  const przebieg = await przebiegProby(sha).catch(() => undefined);

  if (przebieg !== undefined && przebieg.status !== 'completed') {
    spawnSync('gh', ['run', 'cancel', String(przebieg.id)], { stdio: 'inherit' });
  }

  sprzatnij(galaz);
}

const brudne = niezapisane('.');

if (brudne.length > 0 && !values['z-niezapisanymi']) {
  console.error(`Próba idzie na publiczne repo z ostatniego commita, a te zmiany nie są zapisane:\n${brudne.join('\n')}\nZapisz je albo dodaj --z-niezapisanymi.`);
  process.exit(1);
}

const testow = ileTestow(test);

if (testow === 0) {
  console.error(`Żaden test nie pasuje do „${test}” w projekcie ${values.projekt}.`);
  process.exit(1);
}

const plan: PlanProby = { test, projekt: values.projekt, testow, powtorzen: rozdziel(ile, maszyn) };

const sha = zapiszProbe('.', plan, values['z-niezapisanymi']);

const galaz = `proba/${basename(test).replaceAll(/[^\w.-]/gu, '-')}-${sha.slice(0, 8)}`;

console.log(`${testow} testów po ${ile} razy na ${plan.powtorzen.length} maszynach, gałąź ${galaz}.`);

for (const sygnal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.once(sygnal, () => {
    void przerwij(galaz, sha).then(() => {
      process.exit(1);
    });
  });
}

git('.', ['push', '--quiet', 'origin', `${sha}:refs/heads/${galaz}`]);

try {
  const przebieg = await poczekaj(sha);

  const katalog = join('.bramka/proby', sha.slice(0, 8));

  mkdirSync(katalog, { recursive: true });

  await promisify(execFile)('gh', ['run', 'download', String(przebieg.id), '--dir', katalog, '--pattern', 'wynik-*']);

  const maszyny = globSync(join(katalog, '*', PLIK_WYNIKU)).map((plik) => {
    const wynik: WynikMaszyny = JSON.parse(readFileSync(plik, 'utf8'));

    return wynik;
  });

  const { przeszlo, razem, pewne, wiersze } = podsumuj(plan, maszyny);

  console.log(wiersze.join('\n'));
  console.log(`\nPrzebieg: ${przebieg.html_url}\nWyniki: ${katalog}. Ślad nieudanych: gh run download ${przebieg.id} --pattern 'slad-*'`);
  process.exitCode = pewne && przeszlo === razem ? 0 : 1;
} finally {
  sprzatnij(galaz);
}
