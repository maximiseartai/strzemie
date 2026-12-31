import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import playwright from '../../playwright.config.ts';
import { czasCzesci } from '../ci/podzial.ts';
import { podzielE2e, PROJEKTY_E2E, PRZEGLADAREK_NARAZ, type CzasyE2e, type TestE2e } from '../ci/podzial-e2e.ts';

const KORZEN = join(import.meta.dirname, '../..');

const zmierzone: CzasyE2e = JSON.parse(readFileSync(join(KORZEN, 'narzedzia/ci/czasy-e2e.json'), 'utf8'));

const zmierzoneTesty = Object.entries(zmierzone).flatMap(([projekt, znane]) => Object.keys(znane).map((nazwa) => ({ projekt, nazwa })));

function klucze(lista: readonly TestE2e[]): string[] {
  return lista.map(({ projekt, nazwa }) => `${projekt} ${nazwa}`).toSorted();
}

function testy(...nazwy: readonly string[]): TestE2e[] {
  return nazwy.map((nazwa) => ({ projekt: 'chromium', nazwa }));
}

describe('podział e2e na części', () => {
  it('bramka puszcza każdy projekt, który jest w konfiguracji Playwrighta', () => {
    expect(playwright.projects?.map(({ name }) => name)).toEqual(PROJEKTY_E2E);
  });

  it.each([1, 2, 5, 14, 40])('przy %i częściach każdy test trafia do dokładnie jednej', (ileCzesci) => {
    const nowy = { projekt: 'chromium', nazwa: 'nowy.test.ts › jeszcze bez czasu' };

    const czesci = podzielE2e([...zmierzoneTesty, nowy], zmierzone, ileCzesci);

    expect(czesci).toHaveLength(ileCzesci);
    expect(klucze(czesci.flat())).toEqual(klucze([...zmierzoneTesty, nowy]));
  });

  it('najwolniejsza część jest najwyżej o jedną dziesiątą dłuższa od równego podziału', () => {
    const czasy = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`t${i}`, 5 + (i % 17)]));

    const czesci = podzielE2e(testy(...Object.keys(czasy)), { chromium: { ...czasy, t60: 140, t61: 110 } }, 6);

    const koncowe = czesci.map((czesc) => czasCzesci(czesc.map(({ nazwa }) => ({ ...czasy, t60: 140, t61: 110 })[nazwa] ?? 0), PRZEGLADAREK_NARAZ));

    const rowno = koncowe.reduce((suma, czasS) => suma + czasS, 0) / koncowe.length;

    expect(Math.max(...koncowe)).toBeLessThan(rowno * 1.1);
  });

  it('nowy test bez czasu liczy się jak typowy, a nie jak darmowy', () => {
    const czesci = podzielE2e(testy('a', 'b', 'c', 'nowy1', 'nowy2', 'nowy3', 'nowy4'), { chromium: { a: 10, b: 10, c: 10 } }, 2);

    expect(czesci.map((czesc) => czesc.length).toSorted((a, b) => a - b)).toEqual([3, 4]);
  });

  it('części w workflow są ponumerowane od 1 bez dziur, bo numer mówi, co część puszcza', () => {
    const workflow = readFileSync(join(KORZEN, '.github/workflows/sprawdz.yml'), 'utf8');

    const numeracje = [...workflow.matchAll(/czesc: \[([\d, ]+)\]/gu)].map(([, numery = '']) => numery.split(', ').map(Number));

    expect(numeracje.length).toBeGreaterThan(0);

    for (const numery of numeracje) {
      expect(numery).toEqual(numery.map((_, indeks) => indeks + 1));
    }
  });
});
