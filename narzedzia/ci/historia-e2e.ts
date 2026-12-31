import { spawnSync } from 'node:child_process';
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { porazkiZDziennika, testyZDziennika, type Znak } from './dziennik-e2e.ts';
import type { GitHub, Przebieg } from './github.ts';

const ILE_PRZEBIEGOW = 30;

const ILE_NARAZ = 6;

const PAMIEC = '.bramka/historia';

export interface DawnyPrzebieg {
  readonly sha: string;
  readonly wMain: boolean;
  readonly testy: Readonly<Record<string, Znak>>;
}

function liczba(przebiegi: readonly DawnyPrzebieg[], test: string): string {
  return `${przebiegi.filter(({ testy }) => testy[test] === '✘').length} z ${przebiegi.length}`;
}

export function opiszHistorie(test: string, przebiegi: readonly DawnyPrzebieg[]): string {
  const zTestem = przebiegi.filter(({ testy }) => testy[test] === '✓' || testy[test] === '✘');

  const nieudane = zTestem.filter(({ testy }) => testy[test] === '✘');

  if (zTestem.length === 0) {
    return `„${test}”: nowa porażka. Test nie biegł w żadnym z ${przebiegi.length} ostatnich przebiegów.`;
  }

  if (nieudane.length === 0) {
    return `„${test}”: nowa porażka. W ${zTestem.length} ostatnich przebiegach przechodził zawsze.`;
  }

  const naMain = zTestem.filter(({ wMain }) => wMain);

  const naKandydatach = zTestem.filter(({ wMain }) => !wMain);

  return `„${test}”: znana porażka, ${liczba(zTestem, test)} ostatnich przebiegów. Na kodzie z main ${liczba(naMain, test)}, na kandydatach ${liczba(naKandydatach, test)}. Padał na: ${nieudane.map(({ sha }) => sha.slice(0, 8)).join(', ')}.`;
}

function jestWMain(sha: string): boolean {
  return spawnSync('git', ['merge-base', '--is-ancestor', sha, 'origin/main'], { stdio: 'ignore' }).status === 0;
}

function znakiTestow(dziennik: string): Record<string, Znak> {
  return Object.fromEntries(testyZDziennika(dziennik).map(({ znak, projekt, nazwa }) => [`[${projekt}] › ${nazwa}`, znak]));
}

async function wczytajPrzebieg(github: GitHub, { id, head_sha: sha }: Przebieg, pamiec: string): Promise<DawnyPrzebieg> {
  const zapamietany = join(pamiec, `${id}.json`);

  if (!existsSync(zapamietany)) {
    const testy = znakiTestow(await github.dziennik(id));

    mkdirSync(pamiec, { recursive: true });
    writeFileSync(zapamietany, JSON.stringify(testy));
  }

  const testy: Readonly<Record<string, Znak>> = JSON.parse(readFileSync(zapamietany, 'utf8'));

  return { sha, wMain: jestWMain(sha), testy };
}

export async function historiaZGitHuba(github: GitHub, ten: Przebieg, pamiec = PAMIEC): Promise<string[]> {
  try {
    const porazki = porazkiZDziennika(await github.dziennik(ten.id));

    if (porazki.length === 0) {
      return [];
    }

    const kolejka = (await github.przebiegi('status=completed'))
      .filter(({ id, conclusion, head_branch: galaz }) => id !== ten.id && !galaz.startsWith('proba/') && (conclusion === 'success' || conclusion === 'failure'))
      .slice(0, ILE_PRZEBIEGOW);

    const dawne: DawnyPrzebieg[] = [];

    await Promise.all(
      Array.from({ length: ILE_NARAZ }, async () => {
        for (let przebieg = kolejka.shift(); przebieg !== undefined; przebieg = kolejka.shift()) {
          dawne.push(await wczytajPrzebieg(github, przebieg, pamiec));
        }
      }),
    );

    const zTestami = dawne.filter(({ testy }) => Object.keys(testy).length > 0);

    return porazki.map((test) => opiszHistorie(test, zTestami));
  } catch (blad) {
    return [`Historii porażek nie udało się pobrać: ${String(blad)}`];
  }
}

export function historiaZTegoKomputera(katalog: string, dziennik: string): string[] {
  const dawne = globSync(join(dirname(dirname(dziennik)), '*', basename(dziennik)), { cwd: katalog }).filter((plik) => plik !== dziennik);

  const przebiegi = dawne
    .map((plik) => ({ sha: basename(dirname(plik)), testy: znakiTestow(readFileSync(join(katalog, plik), 'utf8')) }))
    .flatMap(({ sha, testy }) => (Object.keys(testy).length === 0 ? [] : [{ sha, testy, wMain: jestWMain(sha) }]));

  return porazkiZDziennika(readFileSync(join(katalog, dziennik), 'utf8')).map((test) => opiszHistorie(test, przebiegi));
}
