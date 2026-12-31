import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { porazkiZDziennika, testyZDziennika } from '../ci/dziennik-e2e.ts';
import type { GitHub, Przebieg } from '../ci/github.ts';
import { historiaZGitHuba, historiaZTegoKomputera, opiszHistorie } from '../ci/historia-e2e.ts';

const katalogi: string[] = [];

afterAll(() => {
  for (const katalog of katalogi) {
    rmSync(katalog, { recursive: true });
  }
});

function pustyKatalog(): string {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-historia-'));

  katalogi.push(katalog);

  return katalog;
}

function wierszGitHuba(znak: string, nazwa: string, czas = ' (8.3s)'): string {
  return `Przeglądarka, część 5\tRun npm run bramka\t2026-12-31T04:40:00.0000000Z   ${znak}   10 [chromium] › aplikacja/web/e2e/rama.test.ts:245:1 › ${nazwa}${czas}`;
}

const TEST = '[chromium] › rama.test.ts › schematy z wiatrem';

function przebieg(id: number, head_branch: string, conclusion = 'failure'): Przebieg {
  return { id, head_branch, conclusion, event: 'push', status: 'completed', head_sha: `${id}`.repeat(40).slice(0, 40), html_url: '', path: '', run_started_at: '', updated_at: '' };
}

describe('dziennik e2e', () => {
  it('czyta znak, projekt, nazwę i czas z wiersza GitHuba i z wiersza na tym komputerze', () => {
    const dziennik = [
      wierszGitHuba('✘', 'schematy z wiatrem'),
      wierszGitHuba('-', 'tylko mysz', ''),
      '  ✓  3 [drugi] › aplikacja/web/e2e/kamera.test.ts:9:1 › grupa › gest (1.2m)',
      'zwykły wiersz',
    ].join('\n');

    expect(testyZDziennika(dziennik)).toEqual([
      { znak: '✘', projekt: 'chromium', nazwa: 'rama.test.ts › schematy z wiatrem', czasS: 8.3 },
      { znak: '-', projekt: 'chromium', nazwa: 'rama.test.ts › tylko mysz', czasS: 0 },
      { znak: '✓', projekt: 'drugi', nazwa: 'kamera.test.ts › grupa › gest', czasS: 72 },
    ]);
    expect(porazkiZDziennika(dziennik)).toEqual([TEST]);
  });
});

describe('historia porażki', () => {
  const przeszedl = { sha: 'a'.repeat(40), wMain: true, testy: { [TEST]: '✓' } } as const;

  const padlNaKandydacie = { sha: 'b'.repeat(40), wMain: false, testy: { [TEST]: '✘' } } as const;

  it.each([
    ['nigdy nie biegł', [{ ...przeszedl, testy: { inny: '✓' } }], 'nowa porażka. Test nie biegł w żadnym z 1'],
    ['zawsze przechodził', [przeszedl, przeszedl], 'nowa porażka. W 2 ostatnich przebiegach przechodził zawsze'],
    ['padał tylko na kandydatach', [przeszedl, padlNaKandydacie], 'znana porażka, 1 z 2 ostatnich przebiegów. Na kodzie z main 0 z 1, na kandydatach 1 z 1. Padał na: bbbbbbbb.'],
    ['padał na main', [{ ...padlNaKandydacie, wMain: true }, przeszedl], 'Na kodzie z main 1 z 2, na kandydatach 0 z 0'],
  ] as const)('%s', (_, przebiegi, opis) => {
    expect(opiszHistorie(TEST, przebiegi)).toContain(opis);
  });

  it('pomija ten przebieg, próby i przebiegi bez e2e, a przeczytane dzienniki pamięta', async () => {
    const pobrane: number[] = [];

    const dzienniki = new Map([
      [1, wierszGitHuba('✘', 'schematy z wiatrem')],
      [2, wierszGitHuba('✓', 'schematy z wiatrem')],
      [3, wierszGitHuba('✘', 'schematy z wiatrem')],
      [4, wierszGitHuba('✘', 'schematy z wiatrem')],
      [5, 'padły typy, e2e nie ruszyło'],
    ]);

    const github: GitHub = {
      przebiegi: () => Promise.resolve([przebieg(1, 'kolejka/kandydat'), przebieg(2, 'main', 'success'), przebieg(3, 'kolejka/kandydat'), przebieg(4, 'proba/abc'), przebieg(5, 'kolejka/kandydat')]),
      zadania: () => Promise.resolve([]),
      dziennik: (id) => {
        pobrane.push(id);

        return Promise.resolve(dzienniki.get(id) ?? '');
      },
    };

    const pamiec = pustyKatalog();

    const pierwsza = await historiaZGitHuba(github, przebieg(1, 'kolejka/kandydat'), pamiec);

    expect(pierwsza).toEqual([expect.stringContaining('znana porażka, 1 z 2 ostatnich przebiegów')]);
    expect(await historiaZGitHuba(github, przebieg(1, 'kolejka/kandydat'), pamiec)).toEqual(pierwsza);
    expect(pobrane.toSorted((a, b) => a - b)).toEqual([1, 1, 2, 3, 5]);
  });

  it('brak sieci nie wywraca bramki, tylko mówi, że historii nie ma', async () => {
    const github: GitHub = { przebiegi: () => Promise.resolve([]), zadania: () => Promise.resolve([]), dziennik: () => Promise.reject(new Error('brak sieci')) };

    expect(await historiaZGitHuba(github, przebieg(1, 'main'), pustyKatalog())).toEqual([expect.stringContaining('nie udało się pobrać')]);
  });

  it('e2e na tym komputerze porównuje się z wcześniejszymi bramkami stąd', () => {
    const katalog = pustyKatalog();

    for (const [sha, znak] of [
      ['stary1', '✓'],
      ['stary2', '✘'],
      ['ten', '✘'],
    ] as const) {
      mkdirSync(join(katalog, '.bramka', sha), { recursive: true });
      writeFileSync(join(katalog, '.bramka', sha, 'e2e.log'), `  ${znak}  1 [drugi] › aplikacja/web/e2e/wplyw.test.ts:57:1 › najgorsze (2.6s)\n`);
    }

    expect(historiaZTegoKomputera(katalog, '.bramka/ten/e2e.log')).toEqual([expect.stringContaining('znana porażka, 1 z 2 ostatnich przebiegów')]);
  });
});
