import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';

export interface Wynik {
  readonly kod: number;
  readonly wyjscie: string;
}

interface WtyczkaJs {
  readonly name: string;
  readonly specifier: string;
}

export interface ProbneRepo {
  readonly zapisz: (pliki: Readonly<Record<string, string>>) => Promise<void>;
  readonly usun: (plik: string) => Promise<void>;
  readonly czytaj: (plik: string) => Promise<string>;
  readonly git: (...argumenty: readonly string[]) => Promise<Wynik>;
  readonly commit: () => Promise<string>;
  readonly lint: (podstawa?: string) => Promise<Wynik>;
  readonly lintZmienionych: () => Promise<Wynik>;
  readonly zapiszDlug: () => Promise<Wynik>;
  readonly typy: (...argumenty: readonly string[]) => Promise<Wynik>;
  readonly dajBiblioteki: () => Promise<void>;
}

const KORZEN = resolve(import.meta.dirname, '../..');

const SPRAWDZ = join(KORZEN, 'narzedzia/lint/sprawdz.ts');

export const DLUG = 'narzedzia/lint/dlug.json';

const SCIEZKA_BEZ_NPM = (process.env['PATH'] ?? '').split(delimiter).filter((katalog) => !katalog.endsWith(join('node_modules', '.bin'))).join(delimiter);

const katalogi: string[] = [];

export async function posprzataj(): Promise<void> {
  await Promise.all(katalogi.splice(0).map((katalog) => rm(katalog, { recursive: true })));
}

export async function konfiguracja(reguly: Readonly<Record<string, string>> = {}): Promise<string> {
  const wzor: { readonly jsPlugins: readonly WtyczkaJs[]; readonly rules: Readonly<Record<string, string>> } = JSON.parse(
    await readFile(join(KORZEN, '.oxlintrc.json'), 'utf8'),
  );

  return JSON.stringify({
    ...wzor,
    jsPlugins: wzor.jsPlugins.map(({ name, specifier }) => ({ name, specifier: resolve(KORZEN, specifier) })),
    rules: { ...wzor.rules, ...reguly },
  });
}

function repoWKatalogu(katalog: string): ProbneRepo {
  function uruchom(program: string, argumenty: readonly string[], podstawa = ''): Promise<Wynik> {
    return new Promise((gotowe) => {
      execFile(program, argumenty, { cwd: katalog, env: { ...process.env, PATH: SCIEZKA_BEZ_NPM, DLUG_PODSTAWA: podstawa } }, (blad, stdout, stderr) => {
        gotowe({ kod: blad === null ? 0 : Number(blad.code), wyjscie: `${stdout}${stderr}` });
      });
    });
  }

  const git = (...argumenty: readonly string[]): Promise<Wynik> => uruchom('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...argumenty]);

  return {
    git,
    zapisz: async (nowe) => {
      await Promise.all(
        Object.entries(nowe).map(async ([plik, tresc]) => {
          await mkdir(dirname(join(katalog, plik)), { recursive: true });
          await writeFile(join(katalog, plik), tresc);
        }),
      );
    },
    usun: (plik) => rm(join(katalog, plik)),
    czytaj: (plik) => readFile(join(katalog, plik), 'utf8'),
    commit: async () => {
      await git('add', '--all', '--force');
      await git('commit', '--quiet', '--message', 'zmiana');

      return (await git('rev-parse', 'HEAD')).wyjscie.trim();
    },
    lint: (podstawa) => uruchom(process.execPath, [SPRAWDZ], podstawa),
    lintZmienionych: () => uruchom(process.execPath, [SPRAWDZ, '--zmienione']),
    zapiszDlug: () => uruchom(process.execPath, [SPRAWDZ, '--zapisz']),
    typy: (...argumenty) => uruchom(process.execPath, [join(KORZEN, 'narzedzia/typy.ts'), ...argumenty]),
    dajBiblioteki: async () => {
      await symlink(join(KORZEN, 'node_modules'), join(katalog, 'node_modules'));
      await writeFile(join(katalog, '.gitignore'), 'node_modules\n');
      await writeFile(join(katalog, 'tsconfig.json'), JSON.stringify({ extends: join(KORZEN, 'tsconfig.baza.json'), compilerOptions: { lib: ['ES2024', 'DOM'], types: ['vite/client'] } }));
    },
  };
}

async function nowyKatalog(): Promise<string> {
  const katalog = await mkdtemp(join(tmpdir(), 'strzemie-bramki-'));

  katalogi.push(katalog);

  return katalog;
}

async function zalozRepo(katalog: string, pliki: Readonly<Record<string, string>>): Promise<ProbneRepo> {
  const repo = repoWKatalogu(katalog);

  await repo.git('init', '--quiet', '--initial-branch', 'main');
  await repo.zapisz({ '.oxlintrc.json': await konfiguracja(), 'narzedzia/lint/pusty.json': '{}', ...pliki });

  return repo;
}

export async function probneRepo(pliki: Readonly<Record<string, string>>): Promise<ProbneRepo> {
  return zalozRepo(await nowyKatalog(), pliki);
}

async function zalozWzorzecZDlugiem(pliki: Readonly<Record<string, string>>): Promise<string> {
  const katalog = await nowyKatalog();

  const repo = await zalozRepo(katalog, pliki);

  const { kod, wyjscie } = await repo.zapiszDlug();

  if (kod !== 0) {
    throw new Error(wyjscie);
  }

  await repo.commit();
  await repo.git('switch', '--quiet', '--create', 'praca');

  return katalog;
}

const wzorceZDlugiem = new Map<string, Promise<string>>();

export async function repoZDlugiem(pliki: Readonly<Record<string, string>>): Promise<ProbneRepo> {
  const klucz = JSON.stringify(pliki);

  const wzorzec = wzorceZDlugiem.get(klucz) ?? zalozWzorzecZDlugiem(pliki);

  wzorceZDlugiem.set(klucz, wzorzec);

  const kopia = await nowyKatalog();

  await cp(await wzorzec, kopia, { recursive: true });

  return repoWKatalogu(kopia);
}
