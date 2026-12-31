import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { otworzMagazyn, type Wpis } from '../kolejka/dziennik.ts';
import { czekajace, przejdz, raport, wirtualnyMain, zglos, type Otoczenie } from '../kolejka/kolejka.ts';

const katalogi: string[] = [];

afterAll(() => {
  for (const katalog of katalogi) {
    rmSync(katalog, { recursive: true, force: true });
  }
});

function git(katalog: string, ...argumenty: readonly string[]): string {
  return execFileSync('git', argumenty, { cwd: katalog, encoding: 'utf8' }).trim();
}

function zapisz(katalog: string, pliki: Readonly<Record<string, string>>): void {
  for (const [plik, tresc] of Object.entries(pliki)) {
    mkdirSync(dirname(join(katalog, plik)), { recursive: true });
    writeFileSync(join(katalog, plik), tresc);
  }
}

interface Proba extends Otoczenie {
  readonly slowa: string[];
  readonly galaz: (nazwa: string, pliki: Readonly<Record<string, string>>) => void;
  readonly wpisy: (co: Wpis['co']) => readonly Wpis[];
}

function proba(): Proba {
  const korzen = mkdtempSync(join(tmpdir(), 'strzemie-kolejka-'));

  katalogi.push(korzen);

  const repo = join(korzen, 'repo');

  const drzewo = join(korzen, 'drzewo');

  mkdirSync(repo);
  git(repo, 'init', '--quiet', '--initial-branch', 'main');
  git(repo, 'config', 'user.name', 'Test');
  git(repo, 'config', 'user.email', 'test@example.com');
  zapisz(repo, { 'wspolny.txt': 'main\n', 'narzedzia/lint/dlug.json': '{"a": 9}\n' });
  git(repo, 'add', '.');
  git(repo, 'commit', '--quiet', '--message', 'start');

  const magazyn = otworzMagazyn(join(korzen, 'magazyn'));

  const slowa: string[] = [];

  return {
    repo,
    drzewo,
    main: 'main',
    magazyn,
    slowa,
    odtworzDlug: () => {
      writeFileSync(join(drzewo, 'narzedzia/lint/dlug.json'), `{"a": ${10 - git(drzewo, 'ls-files').split('\n').length}}\n`);

      return undefined;
    },
    sprawdz: (sha) => {
      const przeszla = !git(repo, 'ls-tree', '-r', '--name-only', sha).includes('zepsute');

      return Promise.resolve({ przeszla, powody: przeszla ? [] : ['testy: kod 1'] });
    },
    powiedz: (wiersz) => {
      slowa.push(wiersz);
    },
    galaz: (nazwa, pliki) => {
      git(repo, 'switch', '--quiet', '--create', nazwa, 'main');
      zapisz(repo, pliki);
      git(repo, 'add', '.');
      git(repo, 'commit', '--quiet', '--message', nazwa);
      git(repo, 'switch', '--quiet', 'main');
    },
    wpisy: (co) => magazyn.wpisy().filter((wpis) => wpis.co === co),
  };
}

describe('kolejka w trybie cienia na prawdziwym gicie', () => {
  it('składa paczkę bez commitów scalających, sama rozwiązuje plik długu i nie rusza main', async () => {
    const kolejka = proba();

    const main = git(kolejka.repo, 'rev-parse', 'main');

    kolejka.galaz('a', { 'a.txt': 'a\n', 'narzedzia/lint/dlug.json': '{"a": 5}\n' });
    kolejka.galaz('b', { 'b.txt': 'b\n', 'narzedzia/lint/dlug.json': '{"a": 4}\n' });
    zglos(kolejka, ['a', 'b']);
    await przejdz(kolejka);

    const [wpis] = kolejka.wpisy('wyladowalaby');

    expect(wpis).toMatchObject({ main, galezie: ['a', 'b'] });
    expect(git(kolejka.repo, 'rev-parse', 'main')).toBe(main);
    expect(git(kolejka.drzewo, 'rev-list', '--merges', '--count', 'HEAD')).toBe('0');
    expect(git(kolejka.drzewo, 'ls-files')).toBe('a.txt\nb.txt\nnarzedzia/lint/dlug.json\nwspolny.txt');
    expect(readFileSync(join(kolejka.drzewo, 'narzedzia/lint/dlug.json'), 'utf8')).toBe('{"a": 6}\n');
    expect(czekajace(kolejka)).toEqual([]);
  });

  it('z tych samych zmian zawsze powstaje ten sam SHA, więc wypchnięty kandydat się nie rozjeżdża', async () => {
    const kolejka = proba();

    kolejka.galaz('a', { 'a.txt': 'a\n' });
    zglos(kolejka, ['a']);

    const sprawdzone: string[] = [];

    const czeka: Otoczenie = {
      ...kolejka,
      sprawdz: (sha) => {
        sprawdzone.push(sha);

        return Promise.reject(new Error('Kandydat czeka na GitHuba.'));
      },
    };

    await expect(przejdz(czeka)).rejects.toThrow('czeka na GitHuba');
    await new Promise((gotowe) => {
      setTimeout(gotowe, 1100);
    });
    await expect(przejdz(czeka)).rejects.toThrow('czeka na GitHuba');
    expect(new Set(sprawdzone).size).toBe(1);
    expect(sprawdzone).toHaveLength(2);
  });

  it('w popsutej paczce znajduje winną, resztę przepuszcza, a poprawiona gałąź wraca do kolejki', async () => {
    const kolejka = proba();

    kolejka.galaz('a', { 'a.txt': 'a\n' });
    kolejka.galaz('zla', { 'zepsute.txt': 'x\n' });
    kolejka.galaz('c', { 'c.txt': 'c\n' });
    zglos(kolejka, ['a', 'zla', 'c']);
    await przejdz(kolejka);

    expect(kolejka.wpisy('odbita')).toMatchObject([{ galaz: 'zla', powody: ['testy: kod 1'] }]);
    expect(kolejka.wpisy('wyladowalaby').flatMap((wpis) => (wpis.co === 'wyladowalaby' ? wpis.galezie : []))).toEqual(['a', 'c']);
    expect(czekajace(kolejka)).toEqual([]);

    git(kolejka.repo, 'switch', '--quiet', 'zla');
    git(kolejka.repo, 'mv', 'zepsute.txt', 'dobre.txt');
    git(kolejka.repo, 'commit', '--quiet', '--message', 'poprawka');
    git(kolejka.repo, 'switch', '--quiet', 'main');
    expect(czekajace(kolejka).map(({ galaz }) => galaz)).toEqual(['zla']);
  });

  it('konflikt odbija z nazwą pliku, a zmiana, która weszła do main ręcznie, znika z kolejki i trafia do porównania', async () => {
    const kolejka = proba();

    kolejka.galaz('sporna', { 'wspolny.txt': 'gałąź\n' });
    kolejka.galaz('reczna', { 'r.txt': 'r\n' });
    zapisz(kolejka.repo, { 'wspolny.txt': 'nowe\n' });
    git(kolejka.repo, 'commit', '--quiet', '--all', '--message', 'main idzie dalej');
    zglos(kolejka, ['sporna', 'reczna']);
    await przejdz(kolejka);
    expect(kolejka.wpisy('odbita')).toMatchObject([{ galaz: 'sporna', powody: ['Konflikt z main w: wspolny.txt.'] }]);

    git(kolejka.repo, 'cherry-pick', 'reczna');
    await przejdz(kolejka);
    expect(kolejka.wpisy('jest-w-main')).toMatchObject([{ galaz: 'reczna', zdaniemKolejki: 'wyladowalaby' }]);
    expect(raport(kolejka.magazyn.wpisy()).slice(0, 2)).toEqual([
      'Próby bramki: 1, z tego PASS 1.',
      'W main są 1 zmiany z kolejki: 1 zgodnie z nią, 0 mimo odbicia, 0 bez jej sprawdzenia.',
    ]);
  });

  it('gdy main ruszy bez kolejki, dawna zgoda się nie liczy', () => {
    const wpisy = [
      { kiedy: '', co: 'wyladowalaby', sha: 'B', drzewo: '', main: 'A', galezie: ['a'] },
      { kiedy: '', co: 'wyladowalaby', sha: 'C', drzewo: '', main: 'B', galezie: ['b'] },
    ] as const;

    expect(wirtualnyMain('A', wpisy)).toBe('C');
    expect(wirtualnyMain('X', wpisy)).toBe('X');
  });
});

describe('jeden pisarz', () => {
  it('drugi proces nie wejdzie, dopóki pierwszy żyje, a po martwym blokada znika', async () => {
    const katalog = mkdtempSync(join(tmpdir(), 'strzemie-blokada-'));

    katalogi.push(katalog);

    const magazyn = otworzMagazyn(katalog);

    await magazyn.zBlokada(async () => {
      await expect(magazyn.zBlokada(() => Promise.resolve())).rejects.toThrow('prowadzi już proces');
    });

    writeFileSync(join(katalog, 'blokada'), '999999');
    await expect(magazyn.zBlokada(() => Promise.resolve('weszła'))).resolves.toBe('weszła');
  });
});
