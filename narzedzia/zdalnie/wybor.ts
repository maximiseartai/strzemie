import { spawnSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { PROJEKTY_E2E } from '../ci/podzial-e2e.ts';
import { zCzasem, type Czasy } from '../ci/podzial.ts';
import { testyDlaPlikow } from '../szybko/dotkniete.ts';
import { PLIKI_TESTOW } from '../vitest/gdzie-szybciej.ts';
import type { Wycinek } from './przebieg.ts';
import { zakresCalegoZadania, zakresPrzegladarki, zakresTestow, ileCzesci, PLIK_E2E, type Zakres } from './zakres.ts';
import { najblizszyZaliczony, type ZadanieWRepo } from './zaliczone.ts';

const E2E = 'aplikacja/web/e2e';

const zCzasy = z.record(z.string(), z.record(z.string(), z.number()));

const zLista = z.object({ config: z.object({ rootDir: z.string() }), suites: z.array(z.object({ file: z.string() })) });

export const WSZYSTKO: Zakres = { ile: 'wszystko', dlaczego: 'tak podano' };

export interface Wybor {
  readonly zakres: Zakres;
  readonly wycinek?: Wycinek;
}

function wczytaj<Schemat extends z.ZodType>(schemat: Schemat, tekst: string): z.output<Schemat> {
  const w = odczytajJson(schemat, tekst);

  if (!w.ok) throw new Error(w.powod);

  return w.dane;
}

function testyPrzegladarkiZmienioneOd(repo: string, sha: string): string[] {
  const { stdout } = spawnSync(join(repo, 'node_modules/.bin/playwright'), ['test', '--list', '--reporter=json', `--only-changed=${sha}`, ...PROJEKTY_E2E.map((projekt) => `--project=${projekt}`)], { cwd: repo, encoding: 'utf8', maxBuffer: 2 ** 28 });
  const { config, suites } = wczytaj(zLista, stdout);

  return [...new Set(suites.map(({ file }) => relative(repo, join(config.rootDir, file))))].toSorted();
}

function czasyPlikow({ repo, zadanie }: ZadanieWRepo): Czasy {
  const zmierzone = (plik: string): z.output<typeof zCzasy> => wczytaj(zCzasy, readFileSync(join(repo, 'narzedzia/ci', plik), 'utf8'));

  if (zadanie === 'testy') return zmierzone('czasy.json').testy ?? {};
  const plikow = new Map<string, number>();

  for (const [nazwa, czasS] of Object.values(zmierzone('czasy-e2e.json')).flatMap((czasy) => Object.entries(czasy))) {
    const plik = `${E2E}/${nazwa.split(' › ')[0] ?? ''}`;

    plikow.set(plik, (plikow.get(plik) ?? 0) + czasS);
  }

  return Object.fromEntries(plikow);
}

function wycinekZ(wRepo: ZadanieWRepo, pliki: readonly string[], czesciCalosci: number): Wycinek {
  const czasy = czasyPlikow(wRepo);
  const suma = (nazwy: readonly string[]): number => zCzasem(nazwy, czasy).reduce((razem, { czasS }) => razem + czasS, 0);

  return { pliki, czesci: ileCzesci(czesciCalosci, { wybranaS: suma(pliki), calaS: suma(Object.keys(czasy)) }) };
}

async function zakresOd(wRepo: ZadanieWRepo, main: string): Promise<Zakres> {
  const { repo, zadanie } = wRepo;

  if (zadanie === 'statyczne') return { ile: 'wszystko', dlaczego: 'typy i lint patrzą na całość' };
  const { sha, zmienione } = najblizszyZaliczony(wRepo, main);

  if (zadanie === 'przegladarka') return zakresPrzegladarki(zmienione, async () => testyPrzegladarkiZmienioneOd(repo, sha));

  if (zadanie !== 'testy') return zakresCalegoZadania(zadanie, zmienione);
  const tresci = new Map(globSync(PLIKI_TESTOW, { cwd: repo }).map((plik) => [plik, readFileSync(join(repo, plik), 'utf8')]));

  return zakresTestow(zmienione, { dla: await testyDlaPlikow(zmienione), tresci });
}

export interface Prosba {
  readonly zadanie: string;
  readonly czesciCalosci: number;
  readonly podanePliki: readonly string[];
}

export async function wybierz(repo: string, { zadanie, czesciCalosci, podanePliki }: Prosba, main = 'origin/main'): Promise<Wybor> {
  const moje = podanePliki.filter((plik) => PLIK_E2E.test(plik) === (zadanie === 'przegladarka'));
  const zakres: Zakres = moje.length > 0 && ['testy', 'przegladarka'].includes(zadanie) ? { ile: 'pliki', dlaczego: 'tak podano', pliki: moje } : await zakresOd({ repo, zadanie }, main);

  return zakres.ile === 'pliki' ? { zakres, wycinek: wycinekZ({ repo, zadanie }, zakres.pliki, czesciCalosci) } : { zakres };
}
