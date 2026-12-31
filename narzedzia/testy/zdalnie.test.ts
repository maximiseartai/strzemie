import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';

import { gdzieSzybciej, ileTrwaNaGitHubie, plikiZPolecenia, type OstatniePrzebiegi } from '../vitest/gdzie-szybciej.ts';
import { coPadlo, nieznane, przebiegNaZadanie, zModelami } from '../zdalnie/przebieg.ts';

const SPRAWDZ = readFileSync('.github/workflows/sprawdz.yml', 'utf8');

const zPrzebieg = z.looseObject({ on: z.looseObject({ push: z.record(z.string(), z.array(z.string())) }), jobs: z.record(z.string(), z.record(z.string(), z.unknown())) });

const wczytaj = (tekst: string): z.output<typeof zPrzebieg> => zPrzebieg.parse(parse(tekst));

const PLIKI = ['pakiety/silnik/testy/belka.test.ts', 'pakiety/strop/testy/strop.test.ts', 'aplikacja/web/testy/zapis.test.ts'];

it('bierze zadania z bramki bez zmian, ale nie czeka na main i nigdy nie jest czerwone, więc nikt nie dostaje maila', () => {
  const { needs: _czekaNaMain, if: _warunek, ...zwykle } = wczytaj(SPRAWDZ).jobs.testy ?? {};
  expect(wczytaj(przebiegNaZadanie(SPRAWDZ, ['testy']))).toMatchObject({ on: { push: { branches: ['zdalnie/**'] } }, jobs: { testy: { ...zwykle, 'continue-on-error': true } } });
  expect(Object.keys(wczytaj(przebiegNaZadanie(SPRAWDZ, ['testy', 'statyczne'])).jobs)).toEqual(['statyczne', 'testy']);
  expect(przebiegNaZadanie(SPRAWDZ, ['testy'])).not.toContain('needs');
});

it('zwykłe sprawdzanie pomija gałęzie, które liczą się na żądanie', () => {
  expect(wczytaj(SPRAWDZ).on.push['branches-ignore']).toContain('zdalnie/**');
});

it('mówi, jakie zadania są, gdy ktoś poda inne', () => {
  expect(nieznane(SPRAWDZ, ['tsety'])).toMatch(/Nie ma zadań: tsety\. Są: .*testy/u);
  expect(nieznane(SPRAWDZ, ['testy'])).toBeUndefined();
});

it('typy i lint idą razem z modelami, bo to one mówią, że kod modelu się zmienił', () => {
  expect(zModelami(['testy', 'statyczne'])).toEqual(['testy', 'statyczne', 'modele']);
  expect(zModelami(['modele', 'statyczne', 'przegladarka'])).toEqual(['modele', 'statyczne', 'przegladarka']);
});

it('z dziennika zostaje to, co padło', () => {
  expect(coPadlo('2026-12-31T10:00:00Z  FAIL  a.test.ts > dodaje\n2026-12-31T10:00:01Z ✓ inne\n2026-12-31T10:00:02Z AssertionError: 1 to nie 2\n2026-12-31T10:00:02Z AssertionError: 1 to nie 2')).toEqual([' FAIL  a.test.ts > dodaje', 'AssertionError: 1 to nie 2']);
});

it.each([
  [[], 3],
  [['--maxWorkers', '4'], 3],
  [['--changed', 'main'], 3],
  [['--shard=1/4'], 3],
  [['pakiety/silnik'], 1],
  [['./aplikacja/web/testy/zapis.test.ts:12', '--maxWorkers=2'], 1],
  [['-t', 'zapis', 'pakiety'], 2],
])('polecenie z %j to %i plików', (argumenty, ile) => {
  expect(plikiZPolecenia(argumenty, PLIKI)).toHaveLength(ile);
});

it.each([
  ['cały zestaw na bardzo zajętym komputerze', { pracaS: 1776, rdzenie: 16, obciazenie: 55, naGitHubieS: 120 }, 'GitHub'],
  ['kilka plików na bardzo zajętym komputerze', { pracaS: 60, rdzenie: 16, obciazenie: 55, naGitHubieS: 120 }, 'tutaj'],
  ['średni zestaw na wolnym komputerze', { pracaS: 400, rdzenie: 16, obciazenie: 3, naGitHubieS: 120 }, 'tutaj'],
  ['średni zestaw, gdy na GitHubie ostatnio trzeba było czekać', { pracaS: 400, rdzenie: 16, obciazenie: 55, naGitHubieS: 300 }, 'tutaj'],
  ['cały zestaw bez internetu', { pracaS: 1776, rdzenie: 16, obciazenie: 55, naGitHubieS: null }, 'tutaj'],
] as const)('%s', (_, warunki, gdzie) => {
  expect(gdzieSzybciej(warunki).gdzie).toBe(gdzie);
});

it('szacunek zgadza się z pomiarem: ósma część zestawu trwała tutaj 97 s przy obciążeniu 52', () => {
  const { tutajS } = gdzieSzybciej({ pracaS: 1776 / 8, rdzenie: 16, obciazenie: 52, naGitHubieS: null });
  expect(tutajS).toBeGreaterThan(97 * 0.75);
  expect(tutajS).toBeLessThan(97 * 1.25);
});

const przebieg = (display_title: string, minuta: number, conclusion = 'success'): OstatniePrzebiegi[number] => ({ display_title, conclusion, created_at: '2026-12-31T10:00:00Z', updated_at: `2026-12-31T10:0${minuta}:00Z` });

it('czas na GitHubie to środkowy z pięciu ostatnich dobrych prób z samymi testami, razem z kolejką', () => {
  const testy = [1, 2, 3, 2, 4, 9].map((minuta) => przebieg('zdalnie: testy statyczne', minuta));
  expect(ileTrwaNaGitHubie([przebieg('zdalnie: testy przegladarka', 9), przebieg('zdalnie: testy', 9, 'cancelled'), ...testy])).toBe(120);
  expect(ileTrwaNaGitHubie([])).toBeNull();
});
