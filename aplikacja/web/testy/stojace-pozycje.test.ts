import { createRoot, extend, flushSync } from '@react-three/fiber';
import { createElement, Fragment, type ReactNode } from 'react';
import { Group } from 'three';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { StojacePozycje } from '../src/ui/Menu.tsx';
import { BEZ_KARTY_GRAFICZNEJ } from './program-z-ekranem.ts';

const wiersz = (nazwa: string, otwiera = nazwa): ReactNode => createElement('group', { key: nazwa, name: nazwa, userData: { otwiera } });

const ekran = createRoot(new EventTarget());

const wStanie = (otwarte: boolean) => (...pozycje: readonly ReactNode[]): Group['children'] =>
  flushSync(() => ekran.render(createElement(StojacePozycje, { otwarte, children: pozycje }))).getState().scene.children;

const pokaz = wStanie(true);

const zamkniete = wStanie(false);

const nazwy = (pozycje: Group['children']): string[] => pozycje.map(({ name }) => name);

const zamknij = (): void => { flushSync(() => { ekran.render(null); }); };

beforeAll(async () => {
  extend({ Group });
  await ekran.configure({ gl: BEZ_KARTY_GRAFICZNEJ, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } });
});

beforeEach(zamknij);

it('pozycja dopisana do otwartego menu czeka na następne otwarcie', () => {
  expect(nazwy(pokaz(wiersz('Link'), null, wiersz('Agent')))).toEqual(['Link', 'Agent']);
  expect(nazwy(pokaz(wiersz('Link'), wiersz('Porównaj'), wiersz('Agent')))).toEqual(['Link', 'Agent']);
  zamknij();
  expect(nazwy(pokaz(wiersz('Link'), wiersz('Porównaj'), wiersz('Agent')))).toEqual(['Link', 'Porównaj', 'Agent']);
});

it('lista, która po zamknięciu zostaje w drzewie strony, przy następnym otwarciu ma nowe opcje', () => {
  pokaz(wiersz('Reakcja w A'), wiersz('Reakcja w B'));
  expect(nazwy(zamkniete(wiersz('Siła w D1'), wiersz('Siła w D2')))).toEqual(['Siła w D1', 'Siła w D2']);
  expect(nazwy(pokaz(wiersz('Siła w D1'), wiersz('Siła w D2')))).toEqual(['Siła w D1', 'Siła w D2']);
});

it('pozycja, która zniknęła, zostaje na miejscu do zamknięcia menu', () => {
  pokaz(wiersz('Projekty'), wiersz('Link'), wiersz('Agent'));
  expect(nazwy(pokaz(wiersz('Projekty'), null, wiersz('Agent')))).toEqual(['Projekty', 'Link', 'Agent']);
});

it('pozycja robi to, co znaczy teraz, a nie w chwili otwarcia', () => {
  pokaz(wiersz('Warstwa', 'stare warstwy'));
  expect(pokaz(wiersz('Warstwa', 'nowe warstwy')).map(({ userData }) => userData)).toEqual([{ otwiera: 'nowe warstwy' }]);
});

it('grupa zostaje w całości na swoim miejscu', () => {
  const grupa = createElement(Fragment, { key: 'grupa' }, wiersz('Stan naprężenia'), wiersz('Nacisk na grunt'));
  pokaz(wiersz('Link'), grupa);
  expect(nazwy(pokaz(wiersz('Nowa'), wiersz('Link'), grupa))).toEqual(['Link', 'Stan naprężenia', 'Nacisk na grunt']);
});
