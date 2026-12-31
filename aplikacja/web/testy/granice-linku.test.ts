import { koduj, odkoduj } from '@strzemie/edycja/kod';
import { zProjekt, projektStartowy, zGranic } from '@strzemie/silnik';
import { zbudujGotowy } from '@strzemie/uklady';
import { expect, it } from 'vitest';
import { sprawdzTresc, trescZTekstu } from '../src/api/klient.ts';

const belka = projektStartowy();

const zParametrem = (gammaC: number) => ({ ...belka, parametry: { ...belka.parametry, gammaC } });

const rozciagnieta = (u: ReturnType<typeof zbudujGotowy>, ile: number) => ({ ...u, wezly: u.wezly.map((w) => ({ ...w, x: w.x * ile })) });

it('link i plik odrzucają liczbę spoza granic i mówią, co wpisać', async () => {
  for (const zla of [0.01, 0.99, 3.01, 1e9]) {
    const [zLinku, zPliku] = [sprawdzTresc(await odkoduj(await koduj(zParametrem(zla)))), trescZTekstu(JSON.stringify(zParametrem(zla)))];

    for (const w of [zLinku, zPliku]) expect(w.ok ? '' : w.powod, String(zla)).toMatch(/γC: od 1 do 3/);
  }

  const rama = trescZTekstu(JSON.stringify(rozciagnieta(zbudujGotowy('ramaPortalowa'), 1e9)));

  expect(rama.ok ? '' : rama.powod).toMatch(/Współrzędna: od/);
});

it('to, co przyjmuje pole na ekranie, przyjmuje też zapisany dokument', () => {
  const { min, max } = zGranic('gammaC');

  for (const v of [min, max]) expect(zProjekt.safeParse(zParametrem(v)).success).toBe(true);
});
