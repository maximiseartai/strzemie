import { spawnSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { PROJEKTY_E2E } from '../ci/podzial-e2e.ts';
import { zCzasem, type Czasy } from '../ci/podzial.ts';
import { testyDlaPlikow } from '../szybko/dotkniete.ts';
import { dlaczegoWszystkieBezGrafu } from '../szybko/wybierz-testy.ts';
import { PLIKI_TESTOW } from '../vitest/gdzie-szybciej.ts';
import type { Wycinek } from './przebieg.ts';
import { zakresCalegoZadania, zakresPrzegladarki, zakresTestow, ileCzesci, PLIK_E2E, sprawdzajaToTestyNarzedzi, type Zakres } from './zakres.ts';
import { najblizszyZaliczony, type OdCzegoLiczyc, type ZadanieWRepo } from './zaliczone.ts';

const E2E = 'aplikacja/web/e2e';

const ILE_ZNAKOW_SHA = 8;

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

const plikiTestow = (repo: string, zadanie: string): string[] => globSync(zadanie === 'przegladarka' ? `${E2E}/**/*.test.ts` : PLIKI_TESTOW, { cwd: repo });

async function zakresOd(wRepo: ZadanieWRepo, { sha, zmienione }: OdCzegoLiczyc): Promise<Zakres> {
  const { repo, zadanie } = wRepo;

  if (zadanie === 'przegladarka') return zakresPrzegladarki(zmienione, { zeZmianaWImportach: async () => testyPrzegladarkiZmienioneOd(repo, sha), ile: plikiTestow(repo, zadanie).length });

  if (zadanie !== 'testy') return zakresCalegoZadania(zadanie, zmienione);
  const wszystkie = dlaczegoWszystkieBezGrafu(zmienione.filter((plik) => !sprawdzajaToTestyNarzedzi(plik)));

  if (wszystkie !== undefined) return { ile: 'wszystko', dlaczego: wszystkie };
  const tresci = new Map(plikiTestow(repo, zadanie).map((plik) => [plik, readFileSync(join(repo, plik), 'utf8')]));

  return zakresTestow(zmienione, { dla: await testyDlaPlikow(zmienione), tresci });
}

async function zakresDla(wRepo: ZadanieWRepo, main: string): Promise<Zakres> {
  if (wRepo.zadanie === 'statyczne') return { ile: 'wszystko', dlaczego: 'typy i lint patrzą na całość' };
  const od = najblizszyZaliczony(wRepo, main);
  const zakres = await zakresOd(wRepo, od);

  return { ...zakres, dlaczego: `${zakres.dlaczego}, licząc od ${od.sha.slice(0, ILE_ZNAKOW_SHA)}, który przeszedł` };
}

export interface Prosba {
  readonly zadanie: string;
  readonly czesciCalosci: number;
  readonly podanePliki: readonly string[];
}

export async function wybierz(repo: string, { zadanie, czesciCalosci, podanePliki }: Prosba, main = 'origin/main'): Promise<Wybor> {
  const moje = podanePliki.filter((plik) => PLIK_E2E.test(plik) === (zadanie === 'przegladarka'));
  const zakres: Zakres = moje.length > 0 && ['testy', 'przegladarka'].includes(zadanie) ? { ile: 'pliki', dlaczego: 'podane pliki', pliki: moje, zIlu: plikiTestow(repo, zadanie).length } : await zakresDla({ repo, zadanie }, main);

  return zakres.ile === 'pliki' ? { zakres, wycinek: wycinekZ({ repo, zadanie }, zakres.pliki, czesciCalosci) } : { zakres };
}
