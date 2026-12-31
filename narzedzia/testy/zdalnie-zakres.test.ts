import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';

import { git } from '../proba/galaz.ts';
import { ktoreZadanie, przebiegNaZadanie } from '../zdalnie/przebieg.ts';
import { czegoNiePuszczono, ileCzesci, istotneDla, zakresPrzegladarki, zakresTestow, type TestyPrzegladarki, type Zakres } from '../zdalnie/zakres.ts';
import { najblizszyZaliczony, zalicz } from '../zdalnie/zaliczone.ts';

const SPRAWDZ = readFileSync('.github/workflows/sprawdz.yml', 'utf8');

const TRESCI = new Map([
  ['pakiety/strop/testy/strop.test.ts', "import { it } from 'vitest';"],
  ['pakiety/stal/testy/stal.test.ts', "import { it } from 'vitest';"],
  ['aplikacja/web/testy/styl.test.ts', "const pliki = globSync('**/*.css');"],
  ['narzedzia/testy/szybko.test.ts', "import { it } from 'vitest';"],
]);

const DLA = new Map([['pakiety/strop/src/dobierz.ts', ['pakiety/strop/testy/strop.test.ts']]]);

const zakres = (...zmienione: readonly string[]): Zakres => zakresTestow(zmienione, { dla: DLA, tresci: TRESCI });

describe('które testy liczy próba na żądanie', () => {
  it('testy od zmiany i te, które czytają pliki z dysku, bo tego nie widać w importach', () => {
    expect(zakres('pakiety/strop/src/dobierz.ts')).toMatchObject({ ile: 'pliki', pliki: ['aplikacja/web/testy/styl.test.ts', 'pakiety/strop/testy/strop.test.ts'] });
  });

  it('zmiana narzędzia puszcza wszystkie testy narzędzi, bo uruchamiają je jako osobne programy', () => {
    expect(zakres('narzedzia/lint/sprawdz.ts')).toMatchObject({ ile: 'pliki', pliki: ['aplikacja/web/testy/styl.test.ts', 'narzedzia/testy/szybko.test.ts'] });
  });

  it.each(['pakiety/silnik/src/model.ts', 'pakiety/zestaw/src/robotnik.ts', 'package-lock.json', 'narzedzia/vitest/ustawienia.ts'])('wszystkie, gdy nie wiadomo, co zależy od %s', (plik) => {
    expect(zakres('pakiety/strop/src/dobierz.ts', plik)).toMatchObject({ ile: 'wszystko' });
  });

  it('nic, gdy od ostatniego dobrego przebiegu nic się nie zmieniło', () => {
    expect(zakres()).toMatchObject({ ile: 'nic' });
  });
});

const zImportow: TestyPrzegladarki = { zeZmianaWImportach: () => Promise.resolve(['aplikacja/web/e2e/teczka.test.ts']), ile: 70 };

describe('kiedy próba na żądanie puszcza przeglądarkę', () => {
  it.each(['aplikacja/web/src/start.tsx', 'pakiety/stal/src/ksztaltownik.ts', 'aplikacja/serwer/src/main.ts', 'playwright.config.ts', 'pakiety/silnik/testy/pliki-str/belka.str', '.github/actions/przegladarka/action.yml', 'package-lock.json'])('wszystko, gdy zmienił się %s', async (plik) => {
    expect(await zakresPrzegladarki(['aplikacja/web/e2e/teczka.test.ts', plik], zImportow)).toMatchObject({ ile: 'wszystko' });
  });

  it.each(['aplikacja/web/e2e/teczka.test.ts', 'aplikacja/web/e2e/krok.ts', 'pakiety/strop/testy/pomoc.ts'])('tylko testy, które importują %s', async (plik) => {
    expect(await zakresPrzegladarki([plik, 'docs/STROP.md'], zImportow)).toMatchObject({ ile: 'pliki', pliki: ['aplikacja/web/e2e/teczka.test.ts'] });
  });

  it('nic, gdy zmiana nie dotyka programu ani jego testów w przeglądarce', async () => {
    expect(await zakresPrzegladarki(['docs/STROP.md', 'pakiety/strop/testy/strop.test.ts', 'aplikacja/pulpit/src/okno.ts', 'narzedzia/lint/dlug.json'], zImportow)).toMatchObject({ ile: 'nic' });
  });
});

it.each([
  ['pulpit', 'aplikacja/pulpit/e2e/droga.test.ts', true],
  ['pulpit', 'aplikacja/web/src/start.tsx', true],
  ['pulpit', 'aplikacja/web/e2e/teczka.test.ts', false],
  ['szybkosc', 'pakiety/strop/testy/pomiary.ts', true],
  ['szybkosc', 'aplikacja/pulpit/src/okno.ts', false],
  ['weryfikacja', 'weryfikacja/odniesienie/rysy-slupa.json', true],
  ['weryfikacja', 'aplikacja/web/src/start.tsx', false],
  ['modele', '.agents/skills/verify-zapis/model/Zapis.tla', true],
  ['modele', 'aplikacja/web/src/api/zapis.ts', true],
  ['modele', 'narzedzia/lint/sprawdz.ts', false],
])('dla zadania %s zmiana %s liczy się: %s', (zadanie, plik, liczySie) => {
  expect(istotneDla(zadanie, [plik])).toEqual(liczySie ? [plik] : []);
});

describe('przebieg z wybranymi plikami', () => {
  const zJobs = z.object({ jobs: z.record(z.string(), z.looseObject({ strategy: z.object({ matrix: z.object({ czesc: z.array(z.number()) }) }), steps: z.array(z.looseObject({ run: z.string().optional() })) })) });

  it('puszcza te pliki na tylu maszynach, ile trzeba, a reszta zadania zostaje jak w bramce', () => {
    const { jobs } = zJobs.parse(parse(przebiegNaZadanie(SPRAWDZ, ['przegladarka'], new Map([['przegladarka', { pliki: ['aplikacja/web/e2e/teczka.test.ts'], czesci: 2 }]]))));
    const kroki = jobs.przegladarka?.steps.flatMap(({ run }) => run ?? []);
    expect(jobs.przegladarka?.strategy.matrix.czesc).toEqual([1, 2]);
    expect(kroki).toEqual(["node narzedzia/ci/e2e.ts ${{ matrix.czesc }}/2 'aplikacja/web/e2e/teczka.test.ts'"]);
  });

  it('nie udaje, że umie wybrać pliki w zadaniu bez plików', () => {
    expect(() => przebiegNaZadanie(SPRAWDZ, ['statyczne'], new Map([['statyczne', { pliki: ['a.test.ts'], czesci: 1 }]]))).toThrow(/nie umie puścić wybranych plików/u);
  });

  it('po nazwie z GitHuba wiadomo, które zadanie padło', () => {
    expect(['Testy, część 3', 'Przeglądarka, część 12', 'Program na Linuksie', 'Typy, lint i budowa'].map((nazwa) => ktoreZadanie(SPRAWDZ, nazwa))).toEqual(['testy', 'przegladarka', 'pulpit', 'statyczne']);
  });

  it.each([
    [0.5, 1],
    [30, 1],
    [34, 2],
    [99, 3],
    [100, 3],
  ])('%d%% pracy to %d z 3 maszyn', (wybranaS, maszyn) => {
    expect(ileCzesci(3, { wybranaS, calaS: 100 })).toBe(maszyn);
  });
});

describe('od czego liczy się zmiana', () => {
  const katalogi: string[] = [];

  afterAll(() => Promise.all(katalogi.map((katalog) => rm(katalog, { recursive: true }))));

  async function repoZMainem(): Promise<{ readonly repo: string; readonly commit: (plik: string) => Promise<string> }> {
    const repo = await mkdtemp(join(tmpdir(), 'strzemie-zaliczone-'));
    katalogi.push(repo);
    git(repo, ['init', '--quiet', '--initial-branch', 'main']);

    const commit = async (plik: string): Promise<string> => {
      await writeFile(join(repo, plik), plik);
      git(repo, ['add', '--all']);
      git(repo, ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '--quiet', '--no-verify', '--message', plik]);

      return git(repo, ['rev-parse', 'HEAD']);
    };

    await commit('a.ts');
    git(repo, ['switch', '--quiet', '--create', 'praca']);

    return { repo, commit };
  }

  it('od main, a gdy przeszedł bliższy commit, to od niego, osobno dla każdego zadania', async () => {
    const { repo, commit } = await repoZMainem();
    const dobry = await commit('b.ts');
    await commit('c.ts');
    zalicz({ repo, zadanie: 'testy' }, dobry);
    expect(najblizszyZaliczony({ repo, zadanie: 'testy' }, 'main')).toEqual({ sha: dobry, zmienione: ['c.ts'] });
    expect(najblizszyZaliczony({ repo, zadanie: 'przegladarka' }, 'main').zmienione).toEqual(['b.ts', 'c.ts']);
  });

  it('liczy też pliki, których jeszcze nie zapisano', async () => {
    const { repo } = await repoZMainem();
    await writeFile(join(repo, 'nowy.ts'), '');
    await writeFile(join(repo, 'a.ts'), 'inne');
    expect(najblizszyZaliczony({ repo, zadanie: 'testy' }, 'main').zmienione).toEqual(['a.ts', 'nowy.ts']);
  });
});

describe('co PASS przemilcza', () => {
  const wBramce = ['statyczne', 'testy', 'przegladarka', 'szybkosc'];

  it('mówi o każdym zadaniu bramki, które nie ruszyło albo ruszyło w części, i podaje powód', () => {
    const zakresy = new Map<string, Zakres>([
      ['statyczne', { ile: 'wszystko', dlaczego: 'typy i lint patrzą na całość' }],
      ['testy', { ile: 'pliki', dlaczego: 'od zmiany zależy 1 plików', pliki: ['a.test.ts'], zIlu: 521 }],
      ['przegladarka', { ile: 'nic', dlaczego: 'zmiana jej nie dotyka' }],
    ]);

    expect(czegoNiePuszczono({ zakresy, wBramce })).toEqual(['testy: 520 z 521 plików. Wybór: od zmiany zależy 1 plików', 'przegladarka: całe, bo zmiana jej nie dotyka', 'szybkosc: całe, bo nikt o to nie prosił']);
  });

  it('milczy tylko wtedy, gdy ruszyło wszystko', () => {
    expect(czegoNiePuszczono({ zakresy: new Map(wBramce.map((zadanie) => [zadanie, { ile: 'wszystko', dlaczego: 'tak podano' }])), wBramce })).toEqual([]);
  });
});
