import { execFileSync } from 'node:child_process';
import { pbkdf2 } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { KATALOG_WYNIKOW, uruchomBramke, type WynikBramki, type Zlecenie } from '../bramka/bramka.ts';
import { SPRAWDZENIA, WYMAGANE, type Sprawdzenie } from '../bramka/sprawdzenia.ts';
import { sprawdzNaGitHubie } from '../bramka/zdalna.ts';
import type { Przebieg, Zadanie } from '../ci/github.ts';

const katalogi: string[] = [];

afterAll(() => {
  for (const katalog of katalogi) {
    rmSync(katalog, { recursive: true });
  }
});

function git(katalog: string, ...argumenty: readonly string[]): string {
  return execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...argumenty], { cwd: katalog, encoding: 'utf8' }).trim();
}

function czysteRepo(): string {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-bramka-'));

  katalogi.push(katalog);
  git(katalog, 'init', '--quiet');
  writeFileSync(join(katalog, 'kod.ts'), 'export const a = 1;\n');
  writeFileSync(join(katalog, '.gitignore'), `${KATALOG_WYNIKOW}/\n`);
  git(katalog, 'add', '.');
  git(katalog, 'commit', '--quiet', '--message', 'start');

  return katalog;
}

function proba(id: string, polecenie: string, reszta: Partial<Omit<Sprawdzenie, 'github'>> = {}, github: Sprawdzenie['github'] = { dlaczegoNie: 'próba' }): Sprawdzenie {
  return { github, id, polecenie, dowod: { wzor: /(\d+) passed/gu, licz: 'liczba', najmniej: 1, czego: 'testów' }, rdzenie: 1, ...reszta };
}

const DOBRE = proba('testy', 'echo "3 passed"');

function bramka(katalog: string, sprawdzenia: readonly Sprawdzenie[], reszta: Partial<Zlecenie> = {}): Promise<WynikBramki> {
  return uruchomBramke({ katalog, sprawdzenia, wymagane: ['testy'], wybrane: [], czesc: undefined, limitRdzeni: 4, naZywo: false, zdalnie: () => Promise.reject(new Error('Bez GitHuba.')), ...reszta });
}

function zadanie(name: string, conclusion: string | null, trwaS = 60): Zadanie {
  return {
    name,
    conclusion,
    started_at: '2026-12-31T01:00:00Z',
    completed_at: new Date(Date.parse('2026-12-31T01:00:00Z') + trwaS * 1000).toISOString(),
    steps: [{ name: 'Najwolniejszy krok', started_at: '2026-12-31T01:00:00Z', completed_at: '2026-12-31T01:00:50Z' }],
  };
}

function przebieg(sha: string, trwaS = 100, reszta: Partial<Przebieg> = {}): Przebieg {
  return {
    id: 1,
    event: 'push',
    status: 'completed',
    conclusion: 'success',
    head_sha: sha,
    head_branch: 'kolejka/kandydat',
    html_url: 'https://example.com/1',
    path: '.github/workflows/sprawdz.yml',
    run_started_at: '2026-12-31T01:00:00Z',
    updated_at: new Date(Date.parse('2026-12-31T01:00:00Z') + trwaS * 1000).toISOString(),
    ...reszta,
  };
}

function dawnePrzebiegi(trwaS: number): Przebieg[] {
  return Array.from({ length: 19 }, (_, i) => przebieg('dawny', trwaS, { id: i + 2 }));
}

const WATKOW_DYSKU = 4;

const POWTORZEN_OKOLO_SEKUNDY = 1_500_000;

function zajmijWatkiKtorymiNodePiszeNaDysk(): void {
  for (let watek = 0; watek < WATKOW_DYSKU; watek++) {
    pbkdf2('haslo', 'sol', POWTORZEN_OKOLO_SEKUNDY, 64, 'sha512', () => {});
  }
}

describe('bramka przepuszcza tylko to, na co ma dowód', () => {
  it('wszystko przeszło: PASS, dokładny commit i liczba testów w pliku poza gitem', async () => {
    const katalog = czysteRepo();

    const wynik = await bramka(katalog, [DOBRE]);

    const sha = git(katalog, 'rev-parse', 'HEAD');

    expect(wynik).toMatchObject({ sha, wynik: 'PASS', pelna: true, powody: [], sprawdzenia: [{ id: 'testy', dowod: '3 testów' }] });
    expect(JSON.parse(readFileSync(join(katalog, KATALOG_WYNIKOW, sha, 'wynik.json'), 'utf8'))).toEqual(wynik);
    expect(git(katalog, 'status', '--porcelain')).toBe('');
  });

  it('sprawdzenie usunięte z listy', async () => {
    const wynik = await bramka(czysteRepo(), [DOBRE], { wymagane: ['testy', 'lint'] });

    expect(wynik).toMatchObject({ wynik: 'FAIL', powody: ['lint: nieuruchomione'] });
  });

  it.each(WYMAGANE)('usunięcie „%s” z prawdziwej listy', async (usuniete) => {
    const lista = SPRAWDZENIA.flatMap(({ id }) => (id === usuniete ? [] : [proba(id, 'echo "1 passed"')]));

    const wynik = await bramka(czysteRepo(), lista, { wymagane: WYMAGANE });

    expect(wynik).toMatchObject({ wynik: 'FAIL', powody: [`${usuniete}: nieuruchomione`] });
  });

  it.each([
    ['zero testów', 'echo "0 passed"', 'testy: 0 testów, a trzeba co najmniej 1'],
    ['pusty wydruk i kod 0', 'true', 'testy: 0 testów, a trzeba co najmniej 1'],
    ['błąd mimo dobrego wydruku', 'echo "3 passed"; exit 1', 'testy: 3 testów, kod 1'],
    ['przerwane w połowie', 'echo "3 passed"; kill -9 $$', 'testy: 3 testów, przerwane przez SIGKILL'],
  ])('%s', async (_, polecenie, powod) => {
    expect(await bramka(czysteRepo(), [proba('testy', polecenie)])).toMatchObject({ wynik: 'FAIL', powody: [powod] });
  });

  it('za mało sprawdzonych pakietów', async () => {
    const wynik = await bramka(czysteRepo(), [proba('testy', 'echo ok', { dowod: { wzor: /ok/gu, licz: 'trafienia', najmniej: 2, czego: 'pakietów' } })]);

    expect(wynik.powody).toEqual(['testy: 1 pakietów, a trzeba co najmniej 2']);
  });
});

describe('bramka sprawdza jeden commit', () => {
  it('nie rusza na brudnym drzewie', async () => {
    const katalog = czysteRepo();

    writeFileSync(join(katalog, 'nowy.ts'), '');

    expect(await bramka(katalog, [DOBRE])).toMatchObject({ wynik: 'FAIL', powody: [expect.any(String), 'nowy plik nowy.ts'], sprawdzenia: [] });
  });

  it.each([
    ['plik zmieniony w trakcie', 'echo x >> kod.ts', 'W trakcie pojawił się zmieniony plik kod.ts'],
    ['plik zmieniony i cofnięty', 'cp kod.ts .bramka/k; echo x >> kod.ts; cat .bramka/k > kod.ts', 'W trakcie pojawił się zmieniony plik kod.ts'],
    ['plik zostawiony przez narzędzie', 'mkdir -p .vitest/json; touch .vitest/json/output.json', 'W trakcie pojawił się nowy plik .vitest/json/output.json'],
    ['nowy commit', 'git -c user.name=T -c user.email=t@example.com commit -q --allow-empty -m x', 'W trakcie zmienił się commit.'],
  ])('%s', async (_, polecenie, powod) => {
    const wynik = await bramka(czysteRepo(), [proba('testy', `${polecenie}; echo "3 passed"`)]);

    expect(wynik.wynik).toBe('FAIL');
    expect(wynik.powody).toContain(powod);
  });

  it('gdy podaje wynik, dziennik jest już na dysku, także gdy dysk nie nadąża', async () => {
    const katalog = czysteRepo();

    zajmijWatkiKtorymiNodePiszeNaDysk();

    const wynik = await bramka(katalog, [DOBRE]);

    expect(readFileSync(join(katalog, wynik.sprawdzenia[0]?.dziennik ?? ''), 'utf8')).toContain('passed');
  });

  it('dopóki trwa, w pliku stoi wynik negatywny, więc przerwana nie zostawia PASS', async () => {
    const katalog = czysteRepo();

    const wynik = await bramka(katalog, [proba('testy', `cat ${KATALOG_WYNIKOW}/*/wynik.json; echo "3 passed"`)]);

    const dziennik = readFileSync(join(katalog, wynik.sprawdzenia[0]?.dziennik ?? ''), 'utf8');

    expect(dziennik).toContain('"wynik": "FAIL"');
    expect(dziennik).toContain('Bramka nie doszła do końca.');
    expect(wynik.wynik).toBe('PASS');
  });
});

describe('część na GitHubie', () => {
  const ZDALNE = proba('lint', 'exit 1', {}, { zadanie: 'Lint', czesci: 2, wyborCzesci: () => '' });

  const DOBRE_ZADANIA = [zadanie('Lint, część 1', 'success'), zadanie('Lint, część 2', 'success')];

  function zGitHubem(przebiegi: (sha: string) => readonly Przebieg[], zadania: readonly Zadanie[] = DOBRE_ZADANIA): Promise<WynikBramki> {
    let minelo = 0;

    const zegar = { teraz: () => minelo, czekaj: (ms: number) => { minelo += ms;

 return Promise.resolve(); } };

    return bramka(czysteRepo(), [DOBRE, ZDALNE], {
      wymagane: ['testy', 'lint'],
      zdalnie: (sha, zdalne) => sprawdzNaGitHubie({ przebiegi: () => Promise.resolve(przebiegi(sha)), zadania: () => Promise.resolve(zadania), dziennik: () => Promise.resolve('') }, sha, zdalne, zegar),
    });
  }

  it('domyślna bramka niczego nie uruchamia na tym komputerze i wymaga każdego swojego sprawdzenia', () => {
    expect(SPRAWDZENIA.filter(({ github }) => 'dlaczegoNie' in github).map(({ id }) => id)).toEqual([]);
    expect(SPRAWDZENIA.map(({ id }) => id).toSorted()).toEqual([...WYMAGANE].toSorted());
  });

  it('PASS wymaga obu części, a zdalnego polecenia nie puszcza tutaj', async () => {
    expect(await zGitHubem((sha) => [przebieg(sha)])).toMatchObject({
      wynik: 'PASS',
      sprawdzenia: [{ id: 'lint', gdzie: 'GitHub', dowod: '2 zadań na GitHubie' }, { id: 'testy', gdzie: 'ten komputer' }],
    });
  });

  it.each([
    ['nie ma przebiegu', () => []],
    ['przebieg jest dla innego commita', () => [przebieg('0'.repeat(40))]],
    ['przebieg jest z pull requesta, czyli z innego drzewa', (sha: string) => [przebieg(sha, 100, { event: 'pull_request' })]],
    ['przebieg się nie kończy', (sha: string) => [przebieg(sha, 100, { status: 'in_progress', conclusion: null })]],
  ])('%s', async (_, przebiegi) => {
    const wynik = await zGitHubem(przebiegi);

    expect(wynik.wynik).toBe('FAIL');
    expect(wynik.powody).toContain('lint: nieuruchomione');
  });

  it('błąd połączenia to porażka z powodem', async () => {
    const wynik = await bramka(czysteRepo(), [DOBRE, ZDALNE], { wymagane: ['testy', 'lint'], zdalnie: () => Promise.reject(new Error('brak sieci')) });

    expect(wynik).toMatchObject({ wynik: 'FAIL', powody: ['Część na GitHubie się nie udała: brak sieci', 'testy: nieuruchomione', 'lint: nieuruchomione'], sprawdzenia: [] });
  });

  it.each([
    ['zadanie nie przeszło', [zadanie('Lint, część 1', 'success'), zadanie('Lint, część 2', 'failure')], 'lint: Lint, część 2: failure'],
    ['zadanie pominięte', [zadanie('Lint, część 1', 'skipped'), zadanie('Lint, część 2', 'success')], 'lint: Lint, część 1: skipped'],
    ['zadania nie ma', [zadanie('Lint, część 1', 'success')], 'lint: Lint, część 2: nie ma'],
  ])('%s', async (_, zadania, powod) => {
    expect(await zGitHubem((sha) => [przebieg(sha)], zadania)).toMatchObject({ wynik: 'FAIL', powody: ['testy: nieuruchomione', powod] });
  });

  it('sprawdzenia na tym komputerze ruszają dopiero po zielonym GitHubie', async () => {
    const katalog = czysteRepo();

    const slad = join(katalog, KATALOG_WYNIKOW, 'ruszylo');

    const tutejsze = proba('testy', `echo x > ${slad}; echo "3 passed"`);

    const czerwone = await bramka(katalog, [tutejsze, ZDALNE], {
      wymagane: ['testy', 'lint'],
      zdalnie: (sha, zdalne) =>
        sprawdzNaGitHubie({ przebiegi: () => Promise.resolve([przebieg(sha)]), zadania: () => Promise.resolve([zadanie('Lint, część 1', 'failure')]), dziennik: () => Promise.resolve('') }, sha, zdalne),
    });

    expect(czerwone.wynik).toBe('FAIL');
    expect(existsSync(slad)).toBe(false);
  });

  it('przebieg na main, który pominął sprawdzony już commit, nie zasłania przebiegu kandydata', async () => {
    const wynik = await zGitHubem((sha) => [przebieg(sha, 10, { id: 9, head_branch: 'main' }), przebieg(sha)]);

    expect(wynik.wynik).toBe('PASS');
  });

  it('jeden wolny przebieg ostrzega z nazwą kroku, a blokuje dopiero P90', async () => {
    const wolne = [zadanie('Lint, część 1', 'success', 250), zadanie('Lint, część 2', 'success')];

    const raz = await zGitHubem((sha) => [przebieg(sha, 320), ...dawnePrzebiegi(200)], wolne);

    expect(raz.wynik).toBe('PASS');
    expect(raz.ostrzezenia).toContain('Lint, część 1 trwało 250 s, a ma trwać do 240. Najdłuższy krok: Najwolniejszy krok, 50 s.');

    expect(await zGitHubem((sha) => [przebieg(sha, 320), ...dawnePrzebiegi(400)], wolne)).toMatchObject({ wynik: 'FAIL', powody: expect.arrayContaining([expect.stringContaining('P90 z ostatnich przebiegów to 400 s')]) });
    expect(await zGitHubem((sha) => [przebieg(sha, 250), ...dawnePrzebiegi(400)])).toMatchObject({ wynik: 'PASS' });
  });

  it.each(['proba/a', 'pomiar/a'])('długie przebiegi pomiarowe z gałęzi %s nie zamykają bramki', async (galaz) => {
    const pomiary = dawnePrzebiegi(4000).map((dawny) => ({ ...dawny, head_branch: galaz }));

    expect(await zGitHubem((sha) => [przebieg(sha, 320), ...pomiary, ...dawnePrzebiegi(200)])).toMatchObject({ wynik: 'PASS' });
  });
});

describe('kolejność i obciążenie', () => {
  it('ciężkie sprawdzenia nie idą naraz, a lekkie biegnie obok', async () => {
    const katalog = czysteRepo();

    const slad = join(katalog, KATALOG_WYNIKOW, 'slad');

    const zapisz = (id: string, reszta: Partial<Sprawdzenie>): Sprawdzenie =>
      proba(id, `echo "+${id}" >> ${slad}; sleep 0.2; echo "-${id}" >> ${slad}; echo "1 passed"`, reszta);

    await bramka(katalog, [zapisz('a', { rdzenie: 3 }), zapisz('b', { rdzenie: 3 }), zapisz('c', {})], { wymagane: ['a', 'b', 'c'] });

    const zdarzenia = readFileSync(slad, 'utf8').trim().split('\n');

    expect(zdarzenia.indexOf('+b')).toBeGreaterThan(zdarzenia.indexOf('-a'));
    expect(zdarzenia.indexOf('+c')).toBeLessThan(zdarzenia.indexOf('-a'));
  });
});
