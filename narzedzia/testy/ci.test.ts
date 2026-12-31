import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { SPRAWDZENIA, zadaniaNaGitHubie } from '../bramka/sprawdzenia.ts';
import { KOLEJKA } from '../ci/github.ts';

type Wiersz = Readonly<Record<string, string | number>>;

type Opcje = Readonly<Record<string, string | number | boolean>>;

type Krok = { readonly run: string } | { readonly uses: string; readonly with?: Opcje };

const skrypt = (krok: Krok): string => ('run' in krok ? krok.run : '');

const akcja = (krok: Krok): { readonly nazwa: string; readonly opcje: Opcje } => ('uses' in krok ? { nazwa: krok.uses, opcje: krok.with ?? {} } : { nazwa: '', opcje: {} });

interface Zadanie {
  readonly name: string;
  readonly 'runs-on'?: string;
  readonly if?: string;
  readonly needs?: string | readonly string[];
  readonly 'continue-on-error'?: boolean;
  readonly strategy?: { readonly matrix: Readonly<Record<string, readonly (string | number)[]>> & { readonly include?: readonly Wiersz[] } };
  readonly steps?: readonly Krok[];
}

type Zadania = Readonly<Record<string, Zadanie>>;

interface Workflow {
  readonly jobs: Zadania;
}

interface BiegnaceZadanie {
  readonly zadanie: string;
  readonly maszyna: string;
  readonly bramka: readonly string[];
}

const WORKFLOW = join(import.meta.dirname, '../../.github/workflows');

function wczytaj(plik: string): Workflow {
  const workflow: Workflow = parse(readFileSync(join(WORKFLOW, plik), 'utf8'));

  return workflow;
}

function kombinacje({ strategy }: Zadanie): Wiersz[] {
  const { include, ...osie } = strategy?.matrix ?? {};

  if (include !== undefined) {
    return [...include];
  }

  return Object.entries(osie).reduce<Wiersz[]>((wiersze, [os, wartosci]) => wiersze.flatMap((wiersz) => wartosci.map((wartosc) => ({ ...wiersz, [os]: wartosc }))), [{}]);
}

function podstaw(tekst: string, wiersz: Wiersz): string {
  return tekst.replaceAll(/\$\{\{ matrix\.(\w+) \}\}/gu, (_, os: string) => String(wiersz[os]));
}

function wedlugNazwy<T extends { readonly zadanie: string }>(zadania: readonly T[]): T[] {
  return zadania.toSorted((a, b) => (a.zadanie < b.zadanie ? -1 : 1));
}

function coBiegnie(zadania: Zadania): BiegnaceZadanie[] {
  return Object.values(zadania).flatMap((zadanie) =>
    kombinacje(zadanie).map((wiersz) => ({
      zadanie: podstaw(zadanie.name, wiersz),
      maszyna: podstaw(zadanie['runs-on'] ?? '', wiersz),
      bramka: (zadanie.steps ?? []).map(skrypt).flatMap((run) => (run.startsWith('npm run bramka -- ') ? [podstaw(run.slice('npm run bramka -- '.length), wiersz)] : [])),
    })),
  );
}

function coMaBiec(): Pick<BiegnaceZadanie, 'zadanie' | 'bramka'>[] {
  const polecenia = SPRAWDZENIA.flatMap((sprawdzenie) => {
    const zadania = zadaniaNaGitHubie(sprawdzenie);

    return zadania.map((zadanie, indeks) => ({ zadanie, polecenie: `${sprawdzenie.id}${zadania.length > 1 ? ` --czesc=${indeks + 1}` : ''}` }));
  });

  return [...Map.groupBy(polecenia, ({ zadanie }) => zadanie)].map(([zadanie, czesci]) => ({ zadanie, bramka: [czesci.map(({ polecenie }) => polecenie).join(' ')] }));
}

const { sprawdzony, ...sprawdzajace } = wczytaj('sprawdz.yml').jobs;

const biegnie = coBiegnie(sprawdzajace);

describe('CI puszcza to samo co bramka', () => {
  it('każde sprawdzenie i każda jego część ma swoje zadanie pod nazwą, której szuka bramka', () => {
    expect(wedlugNazwy(biegnie.map(({ zadanie, bramka }) => ({ zadanie, bramka })))).toEqual(wedlugNazwy(coMaBiec()));
  });

  it('gotowy program sprawdza się na systemie, na którym pracuje użytkownik', () => {
    expect(biegnie.flatMap(({ maszyna, bramka }) => (bramka.some((polecenie) => polecenie.startsWith('pulpit-')) ? [`${bramka.join(' ')}: ${maszyna}`] : []))).toEqual(['pulpit-windows --czesc=1: windows-latest', 'pulpit-windows --czesc=2: windows-latest', 'pulpit-linux: ubuntu-latest']);
  });

  it('drugi raz tego samego commita na main nie sprawdza, ale tylko wtedy, gdy wie, że już przeszedł', () => {
    expect(sprawdzony).toMatchObject({ if: "github.ref == 'refs/heads/main'" });

    for (const { needs, if: warunek } of Object.values(sprawdzajace)) {
      expect({ needs, warunek }).toEqual({ needs: 'sprawdzony', warunek: "${{ !cancelled() && needs.sprawdzony.outputs.tak != '1' }}" });
    }
  });

  it('za commit na main poręcza tylko zielony kandydat z kolejki, a nie pomiar, który z założenia jest zielony', () => {
    expect((sprawdzony?.steps ?? []).map(skrypt).join('\n')).toContain(`select(.head_branch | startswith("${KOLEJKA}"))`);
    expect(Object.entries(sprawdzajace).filter(([, zadanie]) => zadanie['continue-on-error'] !== undefined)).toEqual([]);
  });

  it('nieudana próba nie jest awarią, o której GitHub zawiadamia mailem', () => {
    expect(Object.values(wczytaj('proba.yml').jobs).filter(({ strategy }) => strategy !== undefined).map((zadanie) => zadanie['continue-on-error'])).toEqual([true]);
  });

  it('kandydat i próba na 8 maszynach mieszczą się w 60 zadaniach naraz, na które pozwala GitHub', () => {
    expect(biegnie.length + 8).toBeLessThanOrEqual(60);
  });

  it.each(readdirSync(WORKFLOW))('%s: kto sprawdza typy, ma zależności pulpitu albo jawnie je pomija', (plik) => {
    for (const { steps = [] } of Object.values(wczytaj(plik).jobs)) {
      const polecenia = steps.map(skrypt);

      const maBibliotekiPulpitu = polecenia.includes('npm ci --prefix aplikacja/pulpit') || steps.map(akcja).some(({ nazwa, opcje }) => nazwa === './.github/actions/biblioteki' && opcje['pulpit'] === true);

      const sprawdzaTypy = polecenia.some((run) => /^npm run (?:typy$|bramka -- .*\btypy\b)/u.test(run));

      expect(sprawdzaTypy && !maBibliotekiPulpitu).toBe(false);
    }
  });
});

const zapisuje = (plik: string): string[] =>
  Object.values(wczytaj(plik).jobs).flatMap(({ steps = [] }) =>
    steps.map(akcja).flatMap(({ nazwa, opcje }) => (/^actions\/cache(?:\/save)?@/u.test(nazwa) || opcje['cache'] !== undefined || opcje['zapisz'] !== undefined ? [nazwa] : [])),
  );

describe('pamięć podręczna', () => {
  it.each(['sprawdz.yml', 'proba.yml'])('%s tylko czyta, bo pamięci zapisanej na gałęzi nie zobaczy żadna inna, a limit 10 GB jest wspólny', (plik) => {
    expect(zapisuje(plik)).toEqual([]);
  });

  it('zapisuje ją każdy commit na main, dla każdej maszyny, na której coś sprawdzamy', () => {
    const { jobs } = wczytaj('pamiec.yml');

    expect(new Set(coBiegnie(jobs).map(({ maszyna }) => maszyna))).toEqual(new Set(biegnie.map(({ maszyna }) => maszyna)));
    expect(zapisuje('pamiec.yml')).toEqual(['./.github/actions/biblioteki', './.github/actions/przegladarka']);
  });
});
