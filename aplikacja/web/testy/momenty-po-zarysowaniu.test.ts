import { policzPoprawki } from '@strzemie/edycja/rama-po-rysach';
import type { Uklad } from '@strzemie/uklady';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useUklad } from '../src/stan/uklad.ts';
import { MomentyPoZarysowaniu } from '../src/uklad/MomentyPoZarysowaniu.tsx';
import type { UmowaPoprawek } from '../src/uklad/poprawki.ts';
import { ramaZelbetowa } from './ramy-zelbetowe.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, strona } from './strona-w-pamieci.ts';

class BezPomiaru {
  readonly observe = vi.fn<() => void>();

  readonly disconnect = vi.fn<() => void>();
}

const watki = reczneWatki<UmowaPoprawek['pytanie'], UmowaPoprawek['odpowiedz']>();

const duza = (naRyglachKNm: number): Uklad => ramaZelbetowa({ naw: 2, kondygnacji: 4, naRyglachKNm });

const przezWatek = (): void => naEkranie(() => watki.liczacy().oddaj(({ u }) => policzPoprawki(u)));

function pokaz(u: Uklad) {
  useUklad.setState((s) => ({ uklad: u, sesja: s.sesja + 1 }));
  const ekran = strona(MomentyPoZarysowaniu);
  ekran.pokaz({ u });

  return ekran;
}

beforeEach(() => {
  watki.podstaw();
  vi.stubGlobal('ResizeObserver', BezPomiaru);
});

afterEach(() => {
  useUklad.setState({ uklad: null });
  vi.unstubAllGlobals();
});

it('mała rama ma momenty od razu', () => {
  const ekran = pokaz(ramaZelbetowa({ naw: 1, kondygnacji: 1 }));

  expect(ekran.tekst()).toMatch(/Moment w ryglu .+ z \d+,\d.+ do \d+,\d/u);
  ekran.zamknij();
});

it('duża rama czeka na wątek, a po zmianie trzyma poprzednie momenty z podpisem', () => {
  const ekran = pokaz(duza(20));

  expect(ekran.tekst()).toContain('Liczy się rama po zarysowaniu.');
  przezWatek();
  expect(ekran.tekst()).toMatch(/Moment w ryglu .+ z \d+,\d.+ do \d+,\d/u);
  ekran.pokaz({ u: duza(12) });
  expect(ekran.tekst()).toContain('Te są jeszcze sprzed zmiany.');
  przezWatek();
  expect(ekran.tekst()).not.toContain('sprzed zmiany');
  ekran.zamknij();
});

it('gdy wątek padł dwa razy, mówi to zdaniem, a nie udaje, że momenty się nie zmieniły', () => {
  const ekran = pokaz(duza(21));

  for (let raz = 0; raz < 2; raz++) naEkranie(() => watki.liczacy().wywrocSie());

  expect(ekran.tekst()).toContain('Nie udało się policzyć ramy po zarysowaniu.');
  ekran.zamknij();
});
