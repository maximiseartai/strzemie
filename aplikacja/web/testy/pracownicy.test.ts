import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { nowyProjekt } from '@strzemie/silnik';
import { dwaWarianty, teczkaZRzutu, zalozeniaDomyslne } from '@strzemie/strop';
import { ramaWielopietrowa } from '@strzemie/uklady';
import { afterEach, expect, it, vi } from 'vitest';

import type { UmowaDoboruStopy } from '../src/stopa/dobor.ts';
import { policzona, startowaStopa } from '../src/stopa/model.ts';
import type { UmowaStropu } from '../src/teczka/sprawdzanie.ts';
import type { UmowaObwiedni } from '../src/uklad/useWidziany.ts';
import type { UmowaPrac } from '../src/uniesie/usePraca.ts';
import { pracownikWTescie } from './reczny-watek.ts';

const KOD = join(import.meta.dirname, '../src');

const WATEK = /new URL\('(\.[^']+)', import\.meta\.url\), \{ type: 'module' \}|from '(\.[^']+)\?worker(?:&inline)?'/gu;

const pracownicy = (): string[] => [...new Set(readdirSync(KOD, { recursive: true, encoding: 'utf8' }).filter((plik) => /\.tsx?$/u.test(plik)).flatMap((plik) => [...readFileSync(join(KOD, plik), 'utf8').matchAll(WATEK)].map(([, adres, zImportu]) => join(dirname(plik), adres ?? zImportu ?? ''))))].toSorted();

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it.each(pracownicy())('wątek %s słucha pytań, więc ktoś na nie odpowie', async (plik) => {
  const { nasluchow } = pracownikWTescie();
  await import(join(KOD, plik));

  expect(nasluchow()).toBe(1);
});

it('sprawdza wszystkie wątki programu', () => {
  expect(pracownicy().length).toBeGreaterThanOrEqual(9);
});

const przeciazona = () => {
  const p = nowyProjekt();

  return { ...p, obciazenia: p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: o.q1 * 4, q2: o.q2 * 4 } : o)) };
};

function danePrzykladowejStopy() {
  const stopa = policzona(startowaStopa());

  return stopa.ok ? stopa.dane : expect.fail('stopy nie da się policzyć');
}

const malyStrop = () => dwaWarianty({ dlugosc: 6, szerokosc: 5, brzeg: 'sciany' }).map((rzut) => teczkaZRzutu(rzut, zalozeniaDomyslne()))[0] ?? expect.fail('nie ma stropu');

type DlugiePytanie = (UmowaDoboruStopy | UmowaObwiedni | UmowaPrac | UmowaStropu)['pytanie'];

it.each<[string, () => DlugiePytanie]>([
  ['teczka/pracownik.ts', () => ({ rodzaj: 'dobor', teczka: malyStrop(), co: 'prety' })],
  ['uniesie/pracownik.ts', () => ({ rodzaj: 'dobor', zadanie: przeciazona() })],
  ['uklad/obwiednia.worker.ts', () => ({ u: ramaWielopietrowa({ przesla: 2, rozpietosc: 6, pietra: 2, wysokosc: 3, ramy: 1, rozstaw: 5, uzytkowe: 15, wiatr: 10 }), stan: 'sgn', sesja: 1 })],
  ['stopa/dobor.worker.ts', () => danePrzykladowejStopy()],
])('%s liczy długo, więc daje znać, że liczy dalej', async (plik, pytanie) => {
  let sekunda = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (sekunda += 1000));
  const { zlec, wyslane } = pracownikWTescie();
  await import(join(KOD, plik));
  zlec({ co: 'policz', pytanie: pytanie() });

  expect(wyslane.at(-1)?.co).toBe('calosc');
  expect(wyslane.filter(({ co }) => co === 'liczyDalej').length).toBeGreaterThan(2);
});
