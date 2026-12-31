import { execFile } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { availableParallelism, loadavg } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

const KORZEN = join(import.meta.dirname, '../..');

export const PLIKI_TESTOW = ['pakiety/*/testy/**/*.test.ts', 'aplikacja/*/testy/**/*.test.ts', 'narzedzia/testy/**/*.test.ts'];

const WATKI_JEDNEGO_PRZEBIEGU = 4;

const NOWY_PLIK_S = 1.7;

const CALY_ZESTAW_NA_GITHUBIE_S = 120;

const MASZYNY_GITHUBA = 60;

const MASZYNY_JEDNEGO_ZESTAWU = 12;

const JEDNO_ZADANIE_NA_GITHUBIE_S = 90;

const zCzasy = z.object({ testy: z.record(z.string(), z.number()) });

const zPrzebiegi = z.object({ workflow_runs: z.array(z.object({ id: z.number() })) });

const zZadania = z.object({ jobs: z.array(z.object({ status: z.string() })) });

export interface Warunki {
  readonly pracaS: number;
  readonly rdzenie: number;
  readonly obciazenie: number;
  readonly zajeteMaszyny: number | null;
}

export interface Porownanie {
  readonly gdzie: 'tutaj' | 'GitHub';
  readonly tutajS: number;
  readonly naGitHubieS: number;
}

export function gdzieSzybciej({ pracaS, rdzenie, obciazenie, zajeteMaszyny }: Warunki): Porownanie {
  const mojeWatki = WATKI_JEDNEGO_PRZEBIEGU * Math.sqrt(Math.min(1, rdzenie / Math.max(obciazenie, 1)));
  const tutajS = pracaS / mojeWatki;

  if (zajeteMaszyny === null) return { gdzie: 'tutaj', tutajS, naGitHubieS: Number.POSITIVE_INFINITY };
  const brakuje = Math.max(0, zajeteMaszyny + MASZYNY_JEDNEGO_ZESTAWU - MASZYNY_GITHUBA);
  const naGitHubieS = CALY_ZESTAW_NA_GITHUBIE_S + Math.ceil(brakuje / MASZYNY_GITHUBA) * JEDNO_ZADANIE_NA_GITHUBIE_S;

  return { gdzie: naGitHubieS < tutajS ? 'GitHub' : 'tutaj', tutajS, naGitHubieS };
}

const Z_WARTOSCIA = /^(?:--(?:maxWorkers|minWorkers|reporter|testTimeout|hookTimeout|testNamePattern|project|outputFile|bail|retry|pool|config|root|dir|changed|shard)|-[trc])$/u;

export function plikiZPolecenia(argumenty: readonly string[], wszystkie: readonly string[]): readonly string[] {
  const filtry = argumenty.filter((argument, nr) => !argument.startsWith('-') && !Z_WARTOSCIA.test(argumenty[nr - 1] ?? ''));

  return filtry.length === 0 ? wszystkie : wszystkie.filter((plik) => filtry.some((filtr) => plik.includes(filtr.replace(/:\d+$/u, '').replace(/^\.\//u, ''))));
}

function wczytaj<Schemat extends z.ZodType>(schemat: Schemat, tekst: string): z.output<Schemat> {
  const w = odczytajJson(schemat, tekst);

  if (!w.ok) throw new Error(w.powod);

  return w.dane;
}

async function gh<Schemat extends z.ZodType>(schemat: Schemat, sciezka: string): Promise<z.output<Schemat>> {
  const { stdout } = await promisify(execFile)('gh', ['api', `repos/{owner}/{repo}/actions/${sciezka}`], { cwd: KORZEN, maxBuffer: 2 ** 28, timeout: 10_000 });

  return wczytaj(schemat, stdout);
}

async function policzZajeteMaszyny(): Promise<number | null> {
  try {
    const przebiegi = await Promise.all(['in_progress', 'queued'].map(async (stan) => (await gh(zPrzebiegi, `runs?status=${stan}&per_page=50`)).workflow_runs));
    const zadania = await Promise.all(przebiegi.flat().map(async ({ id }) => (await gh(zZadania, `runs/${id}/jobs?per_page=100`)).jobs));

    return zadania.flat().filter(({ status }) => status !== 'completed').length;
  } catch {
    return null;
  }
}

export async function porownajDla(pliki: readonly string[]): Promise<Porownanie> {
  const { testy } = wczytaj(zCzasy, readFileSync(join(KORZEN, 'narzedzia/ci/czasy.json'), 'utf8'));
  const pracaS = pliki.reduce((suma, plik) => suma + (testy[plik] ?? NOWY_PLIK_S), 0);
  const warunki = { pracaS, rdzenie: availableParallelism(), obciazenie: loadavg()[0] ?? 0 };
  const przyWolnymGitHubie = gdzieSzybciej({ ...warunki, zajeteMaszyny: 0 });

  return przyWolnymGitHubie.gdzie === 'tutaj' ? przyWolnymGitHubie : gdzieSzybciej({ ...warunki, zajeteMaszyny: await policzZajeteMaszyny() });
}

export const minut = (sekundy: number): string => `${(sekundy / 60).toFixed(1).replace('.', ',')} min`;

export async function niePuszczajTutajGdyGitHubSzybszy(): Promise<void> {
  const [, , polecenie, ...argumenty] = process.argv;

  if (process.env.CI !== undefined || process.env.STRZEMIE_TESTY_TUTAJ !== undefined || polecenie !== 'run') return;
  const pliki = plikiZPolecenia(argumenty, globSync(PLIKI_TESTOW, { cwd: KORZEN }));
  const { gdzie, tutajS, naGitHubieS } = await porownajDla(pliki);

  if (gdzie === 'tutaj') return;
  console.error(`${pliki.length} plików z testami: tutaj około ${minut(tutajS)}, na GitHubie około ${minut(naGitHubieS)}. Uruchom: npm run zdalnie\nMimo to tutaj: STRZEMIE_TESTY_TUTAJ=1.`);
  process.exit(1);
}
