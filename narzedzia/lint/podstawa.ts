import { spawnSync } from 'node:child_process';

import { przekroczenia, wczytajDlug, type Dlug, type Przekroczenie } from './dlug.ts';
import { KONFIGURACJA, wlaczoneReguly } from './oxlint.ts';
import { KOMENTARZ } from './reszta.ts';

export const PLIK_DLUGU = 'narzedzia/lint/dlug.json';

export const REGULY_POZA_OXLINTEM = ['narzedzia/lint/odstepy.ts', 'narzedzia/lint/punkty-norm.ts'] as const;

const ZADANA_PODSTAWA = process.env['DLUG_PODSTAWA'];

interface Podstawa {
  readonly commit: string;
  readonly dlug: Dlug;
}

function git(...argumenty: readonly string[]): string | undefined {
  const { status, stdout } = spawnSync('git', argumenty, { encoding: 'utf8', maxBuffer: 2 ** 28 });

  return status === 0 ? stdout : undefined;
}

const zeScalanymCommitem = (): readonly string[] => (git('rev-parse', '--quiet', '--verify', 'MERGE_HEAD') === undefined ? ['HEAD'] : ['HEAD', 'MERGE_HEAD']);

const wspolnyZ = (galaz: string): string | undefined => git('merge-base', galaz, ...zeScalanymCommitem());

function wspolnyCommit(): string | undefined {
  if (ZADANA_PODSTAWA === undefined || ZADANA_PODSTAWA === '') {
    return (wspolnyZ('origin/main') ?? wspolnyZ('main') ?? git('rev-parse', 'HEAD'))?.trim();
  }

  const commit = wspolnyZ(ZADANA_PODSTAWA)?.trim();

  if (commit === undefined) {
    throw new Error(`Nie ma z czym porównać długu, bo w tej kopii repo brakuje „${ZADANA_PODSTAWA}”.`);
  }

  return commit;
}

function bramkaJuzByla(commit: string): boolean {
  return git('show', `${commit}:${KONFIGURACJA}`)?.includes(KOMENTARZ) ?? false;
}

export function wczytajPodstawe(): Podstawa | undefined {
  const commit = wspolnyCommit();

  if (commit === undefined || !bramkaJuzByla(commit)) {
    return undefined;
  }

  const tekst = git('show', `${commit}:${PLIK_DLUGU}`);

  return { commit, dlug: tekst === undefined ? new Map() : wczytajDlug(tekst) };
}

export function podwyzszenia(dlug: Dlug, podstawa: Podstawa): Przekroczenie[] {
  const wyzsze = przekroczenia(dlug, podstawa.dlug);

  if (wyzsze.length === 0) {
    return [];
  }

  const dawneReguly = wlaczoneReguly(git('show', `${podstawa.commit}:${KONFIGURACJA}`) ?? '{}');

  const dawnePozaOxlintem = REGULY_POZA_OXLINTEM.map((plik) => git('show', `${podstawa.commit}:${plik}`) ?? '').join('\n');

  return wyzsze.filter(({ regula }) => dawneReguly.has(regula) || dawnePozaOxlintem.includes(`'${regula}'`));
}
