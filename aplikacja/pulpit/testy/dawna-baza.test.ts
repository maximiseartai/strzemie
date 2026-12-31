import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nowyProjekt } from '@strzemie/silnik';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { otworzMagazyn } from '../../serwer/src/baza.ts';
import { skopiujBazeZDawnegoMiejsca } from '../src/dawna-baza.ts';

let katalog: string;

let dawna: string;

let nowa: string;

beforeEach(() => {
  katalog = mkdtempSync(join(tmpdir(), 'strzemie-dawna-'));
  dawna = join(katalog, 'dawna.db');
  nowa = join(katalog, 'nowa.db');
});

afterEach(() => rmSync(katalog, { recursive: true, force: true }));

function zapiszBelke(plik: string, nazwa: string) {
  const magazyn = otworzMagazyn(plik);

  magazyn.dodaj({ ...nowyProjekt(), nazwa });

  return magazyn;
}

function nazwy(plik: string): string[] {
  const magazyn = otworzMagazyn(plik);

  const lista = magazyn.lista().map(({ nazwa }) => nazwa);

  magazyn.zamknij();

  return lista;
}

it('kopiuje belki także wtedy, gdy ostatni zapis leży jeszcze w dzienniku, a starą bazę zostawia', () => {
  const otwarta = zapiszBelke(dawna, 'Garaż');

  expect(existsSync(`${dawna}-wal`)).toBe(true);
  skopiujBazeZDawnegoMiejsca(dawna, nowa);
  otwarta.zamknij();
  expect(nazwy(nowa)).toEqual(['Garaż']);
  expect(nazwy(dawna)).toEqual(['Garaż']);
});

it('nie rusza bazy, która już jest w nowym miejscu', () => {
  zapiszBelke(dawna, 'Stara').zamknij();
  zapiszBelke(nowa, 'Nowa').zamknij();
  skopiujBazeZDawnegoMiejsca(dawna, nowa);
  expect(nazwy(nowa)).toEqual(['Nowa']);
});

it('po przerwanym kopiowaniu zaczyna od początku', () => {
  zapiszBelke(dawna, 'Garaż').zamknij();
  writeFileSync(`${nowa}.przenoszona`, 'połowa pliku');
  skopiujBazeZDawnegoMiejsca(dawna, nowa);
  expect(nazwy(nowa)).toEqual(['Garaż']);
});

it('bez starej bazy nic nie robi', () => {
  skopiujBazeZDawnegoMiejsca(dawna, nowa);
  expect(existsSync(nowa)).toBe(false);
});
