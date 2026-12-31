import { spawnSync } from 'node:child_process';

import { przekroczenia, wczytajDlug, type Dlug, type Przekroczenie } from './dlug.ts';
import { KONFIGURACJA, wlaczoneReguly } from './oxlint.ts';
import { KOMENTARZ } from './reszta.ts';

export const PLIK_DLUGU = 'narzedzia/lint/dlug.json';

export const REGULY_POZA_OXLINTEM = ['narzedzia/lint/odstepy.ts', 'narzedzia/lint/punkty-norm.ts'] as const;

const ZADANA_PODSTAWA = process.env['DLUG_PODSTAWA'];

interface Podstawa {
  readonly commity: readonly string[];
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

function dlugCommita(commit: string): Dlug {
  const tekst = git('show', `${commit}:${PLIK_DLUGU}`);

  return tekst === undefined ? new Map() : wczytajDlug(tekst);
}

function wiekszyZDwoch(jeden: Dlug, drugi: Dlug): Dlug {
  return new Map([...new Set([...jeden.keys(), ...drugi.keys()])].map((plik) => {
    const [a, b] = [jeden.get(plik), drugi.get(plik)];

    return [plik, new Map([...new Set([...(a?.keys() ?? []), ...(b?.keys() ?? [])])].map((regula) => [regula, Math.max(a?.get(regula) ?? 0, b?.get(regula) ?? 0)]))];
  }));
}

function podstawaZ(commity: readonly string[]): Podstawa[] {
  const zBramka = commity.filter(bramkaJuzByla);

  return zBramka.length === 0 ? [] : [{ commity: zBramka, dlug: zBramka.map(dlugCommita).reduce(wiekszyZDwoch) }];
}

export function wczytajPodstawy(): Podstawa[] {
  const wspolny = wspolnyCommit();

  return [...podstawaZ(wspolny === undefined ? [] : [wspolny]), ...podstawaZ(zeScalanymCommitem())];
}

function podwyzszeniaWobec(dlug: Dlug, { commity, dlug: dawny }: Podstawa): Przekroczenie[] {
  const wyzsze = przekroczenia(dlug, dawny);

  if (wyzsze.length === 0) {
    return [];
  }

  const dawneReguly = new Set(commity.flatMap((commit) => [...wlaczoneReguly(git('show', `${commit}:${KONFIGURACJA}`) ?? '{}')]));

  const dawnePozaOxlintem = commity.flatMap((commit) => REGULY_POZA_OXLINTEM.map((plik) => git('show', `${commit}:${plik}`) ?? '')).join('\n');

  return wyzsze.filter(({ regula }) => dawneReguly.has(regula) || dawnePozaOxlintem.includes(`'${regula}'`));
}

export function podwyzszenia(dlug: Dlug, podstawy: readonly Podstawa[]): Przekroczenie[] {
  const wedlugMiejsca = Map.groupBy(podstawy.flatMap((podstawa) => podwyzszeniaWobec(dlug, podstawa)), ({ plik, regula }) => `${plik} ${regula}`);

  return [...wedlugMiejsca.values()].map((miejsca) => miejsca.reduce((ostrzejsze, inne) => (inne.wolno < ostrzejsze.wolno ? inne : ostrzejsze)));
}
