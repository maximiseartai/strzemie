import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { SPRAWDZENIA, zadaniaNaGitHubie } from '../bramka/sprawdzenia.ts';

type Wiersz = Readonly<Record<string, string | number>>;

interface Zadanie {
  readonly name: string;
  readonly if?: string;
  readonly 'runs-on': string;
  readonly needs?: string | readonly string[];
  readonly strategy?: { readonly matrix: Readonly<Record<string, readonly (string | number)[]>> & { readonly exclude?: readonly Wiersz[] } };
  readonly steps: readonly { readonly run?: string }[];
}

const WORKFLOW = join(import.meta.dirname, '../../.github/workflows');

function zadaniaWorkflow(plik: string): Readonly<Record<string, Zadanie>> {
  const { jobs }: { readonly jobs: Readonly<Record<string, Zadanie>> } = parse(readFileSync(join(WORKFLOW, plik), 'utf8'));

  return jobs;
}

const jobs = zadaniaWorkflow('sprawdz.yml');

function kombinacje({ strategy }: Zadanie): Wiersz[] {
  const { exclude = [], ...osie } = strategy?.matrix ?? {};

  return Object.entries(osie)
    .reduce<Wiersz[]>((wiersze, [os, wartosci]) => wiersze.flatMap((wiersz) => wartosci.map((wartosc) => ({ ...wiersz, [os]: wartosc }))), [{}])
    .filter((wiersz) => !exclude.some((bez) => Object.entries(bez).every(([os, wartosc]) => wiersz[os] === wartosc)));
}

function podstaw(tekst: string, wiersz: Wiersz): string {
  return tekst.replaceAll(/\$\{\{ matrix\.(\w+) \}\}/gu, (_, os: string) => String(wiersz[os]));
}

const { sprawdzony, ...sprawdzajace } = jobs;

const biegnie = Object.values(sprawdzajace).flatMap((zadanie) =>
  kombinacje(zadanie).map((wiersz) => ({
    zadanie: podstaw(zadanie.name, wiersz),
    maszyna: zadanie['runs-on'],
    bramka: zadanie.steps.flatMap(({ run = '' }) => (run.startsWith('npm run bramka -- ') ? [podstaw(run.slice('npm run bramka -- '.length), wiersz)] : [])),
  })),
);

const maBiec = new Map<string, string[]>();

for (const sprawdzenie of SPRAWDZENIA) {
  for (const [indeks, zadanie] of zadaniaNaGitHubie(sprawdzenie).entries()) {
    const zCzescia = zadaniaNaGitHubie(sprawdzenie).length > 1 ? ` --czesc=${indeks + 1}` : '';

    maBiec.set(zadanie, [...(maBiec.get(zadanie) ?? []), `${sprawdzenie.id}${zCzescia}`]);
  }
}

describe('CI puszcza to samo co bramka', () => {
  it('każde sprawdzenie i każda jego część ma swoje zadanie pod nazwą, której szuka bramka', () => {
    expect(biegnie.map(({ zadanie, bramka }) => ({ zadanie, bramka })).toSorted((a, b) => (a.zadanie < b.zadanie ? -1 : 1))).toEqual(
      [...maBiec].map(([zadanie, sprawdzenia]) => ({ zadanie, bramka: [sprawdzenia.join(' ')] })).toSorted((a, b) => (a.zadanie < b.zadanie ? -1 : 1)),
    );
  });

  it('drugi raz tego samego commita na main nie sprawdza, ale tylko wtedy, gdy wie, że już przeszedł', () => {
    expect(sprawdzony).toMatchObject({ if: "github.ref == 'refs/heads/main'" });

    for (const { needs, if: warunek } of Object.values(sprawdzajace)) {
      expect({ needs, warunek }).toEqual({ needs: 'sprawdzony', warunek: "${{ !cancelled() && needs.sprawdzony.outputs.tak != '1' }}" });
    }
  });

  it('kandydat i próba na 8 maszynach mieszczą się w 60 zadaniach naraz, a Safari w 5 maszynach macOS', () => {
    expect(biegnie.length + 8).toBeLessThanOrEqual(60);
    expect(biegnie.filter(({ maszyna }) => maszyna.startsWith('macos')).length).toBeLessThanOrEqual(5);
  });

  it('Safari biegnie na macOS, a nie na Linuksie, bo to inna przeglądarka', () => {
    const safari = biegnie.filter(({ bramka }) => bramka.some((polecenie) => polecenie.startsWith('e2e-webkit')));

    expect(safari.length).toBeGreaterThan(0);
    expect(new Set(safari.map(({ maszyna }) => maszyna))).toEqual(new Set(['macos-latest']));
  });

  it.each(readdirSync(WORKFLOW))('%s: kto sprawdza typy, ma zależności pulpitu albo jawnie je pomija', (plik) => {
    for (const { steps } of Object.values(zadaniaWorkflow(plik))) {
      const polecenia = steps.map(({ run = '' }) => run);

      const sprawdzaTypy = polecenia.some((run) => /^npm run (?:typy$|bramka -- .*\btypy\b)/u.test(run));

      expect(sprawdzaTypy && !polecenia.includes('npm ci --prefix aplikacja/pulpit')).toBe(false);
    }
  });
});
