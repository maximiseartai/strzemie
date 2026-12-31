import { execFile } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { availableParallelism, loadavg } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { mediana } from '../ci/podzial.ts';

const KORZEN = join(import.meta.dirname, '../..');

export const PLIKI_TESTOW = ['pakiety/*/testy/**/*.test.ts', 'aplikacja/*/testy/**/*.test.ts', 'narzedzia/testy/**/*.test.ts'];

const WATKI_JEDNEGO_PRZEBIEGU = 4;

const NOWY_PLIK_S = 1.7;

const PRZYGOTOWANIE_MASZYNY_GITHUBA_S = 45;

const zCzasy = z.object({ testy: z.record(z.string(), z.number()) });

const zPrzebiegi = z.object({ workflow_runs: z.array(z.object({ display_title: z.string(), conclusion: z.string().nullable(), created_at: z.string(), updated_at: z.string() })) });

export type OstatniePrzebiegi = z.output<typeof zPrzebiegi>['workflow_runs'];

export interface Warunki {
  readonly pracaS: number;
  readonly rdzenie: number;
  readonly obciazenie: number;
  readonly naGitHubieS: number | null;
}

export interface Porownanie {
  readonly gdzie: 'tutaj' | 'GitHub';
  readonly tutajS: number;
  readonly naGitHubieS: number;
}

export function gdzieSzybciej({ pracaS, rdzenie, obciazenie, naGitHubieS }: Warunki): Porownanie {
  const mojeWatki = WATKI_JEDNEGO_PRZEBIEGU * Math.sqrt(Math.min(1, rdzenie / Math.max(obciazenie, 1)));
  const tutajS = pracaS / mojeWatki;

  return { gdzie: naGitHubieS !== null && naGitHubieS < tutajS ? 'GitHub' : 'tutaj', tutajS, naGitHubieS: naGitHubieS ?? Number.POSITIVE_INFINITY };
}

const SAME_TESTY = /^zdalnie: (?:testy|statyczne|testy statyczne|statyczne testy)$/u;

const ILE_OSTATNICH = 5;

export function ileTrwaNaGitHubie(przebiegi: OstatniePrzebiegi): number | null {
  const trwalyS = przebiegi.flatMap(({ display_title: tytul, conclusion, created_at: od, updated_at: do_ }) => (SAME_TESTY.test(tytul) && conclusion === 'success' ? [(Date.parse(do_) - Date.parse(od)) / 1000] : [])).slice(0, ILE_OSTATNICH);

  return trwalyS.length === 0 ? null : mediana(trwalyS);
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

async function ostatnioNaGitHubieS(): Promise<number | null> {
  try {
    const { stdout } = await promisify(execFile)('gh', ['api', 'repos/{owner}/{repo}/actions/workflows/zdalnie.yml/runs?status=completed&per_page=40'], { cwd: KORZEN, maxBuffer: 2 ** 28, timeout: 10_000 });

    return ileTrwaNaGitHubie(wczytaj(zPrzebiegi, stdout).workflow_runs);
  } catch {
    return null;
  }
}

export async function porownajDla(pliki: readonly string[]): Promise<Porownanie> {
  const { testy } = wczytaj(zCzasy, readFileSync(join(KORZEN, 'narzedzia/ci/czasy.json'), 'utf8'));
  const pracaS = pliki.reduce((suma, plik) => suma + (testy[plik] ?? NOWY_PLIK_S), 0);
  const warunki = { pracaS, rdzenie: availableParallelism(), obciazenie: loadavg()[0] ?? 0 };
  const bezKolejki = gdzieSzybciej({ ...warunki, naGitHubieS: PRZYGOTOWANIE_MASZYNY_GITHUBA_S });

  return bezKolejki.gdzie === 'tutaj' ? bezKolejki : gdzieSzybciej({ ...warunki, naGitHubieS: await ostatnioNaGitHubieS() });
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
