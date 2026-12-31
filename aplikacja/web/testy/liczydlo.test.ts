import type { Projekt } from '@strzemie/silnik';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { Badanie } from '../src/stan/liczydlo.ts';
import type { KawalekProby, Zlecenie } from '../src/stan/zniszczenie.worker.ts';
import { odcinek, PODCIAG } from './badane-belki.ts';
import { reczneWatki, type ReczneWatki } from './reczny-watek.ts';

const { proba, przebieg, siatki } = odcinek(PODCIAG);

const RUCH: KawalekProby = { co: 'ruch', ruch: { przebieg, siatki } };

const samaProba = (mnoznikGraniczny: number): KawalekProby => ({ co: 'proba', proba: { ...proba, mnoznikGraniczny }, powod: null });

const PEKA = samaProba(0.5);

const kopia = (): Projekt => ({ ...PODCIAG });

let watki: ReczneWatki<Zlecenie, KawalekProby>;

let wyniki: Badanie[];

const opis = (): string[] => wyniki.map(({ proba: p, ruch }) => `${p ? 'próba' : 'bez próby'}, ${ruch === null ? 'bez ruchu' : ruch === 'przerwany' || ruch === 'awaria' ? ruch : 'ruch'}`);

const liczydlo = async () => {
  const modul = await import('../src/stan/liczydlo.ts');

  return { ...modul, pytaj: (kto: string, projekt: Projekt, ruch: 'zawsze' | 'gdyPeka' = 'gdyPeka') => modul.zbadaj(kto, projekt, 'srednie', ruch, (b) => void wyniki.push(b)) };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  watki = reczneWatki();
  wyniki = [];
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('po 5 s od próby oddaje ją bez ruchu, uruchamia nowy wątek i nie liczy tej belki drugi raz', async () => {
  const { NAJDLUZEJ_MS, pytaj } = await liczydlo();
  const [cienka, zwykla] = [kopia(), kopia()];
  pytaj('belka', cienka);
  vi.advanceTimersByTime(10 * NAJDLUZEJ_MS);
  watki.liczacy().oddajKawalek(() => PEKA);
  pytaj('widokProby', zwykla, 'zawsze');
  vi.advanceTimersByTime(NAJDLUZEJ_MS - 1);

  expect([opis(), watki.wszystkie.length]).toEqual([['próba, bez ruchu'], 1]);
  vi.advanceTimersByTime(1);

  expect(opis()).toEqual(['próba, bez ruchu', 'próba, przerwany']);
  expect(watki.wszystkie.map((w) => [w.dziala, w.dostarczone.map((z) => z.projekt)])).toEqual([[false, [cienka]], [true, [zwykla]]]);
  pytaj('belka', cienka, 'zawsze');

  expect([opis().at(-1), watki.wszystkie.at(-1)?.dostarczone.length]).toEqual(['próba, przerwany', 1]);
});

it('ruch, który zdążył, nie zatrzymuje wątku, a cofnięcie zmiany bierze wynik z pamięci', async () => {
  const { NAJDLUZEJ_MS, pytaj } = await liczydlo();
  const belka = kopia();
  pytaj('belka', belka, 'zawsze');
  watki.liczacy().oddajKawalek(() => PEKA);
  watki.liczacy().oddaj(() => RUCH);
  vi.advanceTimersByTime(2 * NAJDLUZEJ_MS);

  expect([opis(), watki.zywe().length]).toEqual([['próba, bez ruchu', 'próba, ruch'], 1]);
  pytaj('belka', belka);

  expect([opis().at(-1), watki.czekaja()]).toEqual(['próba, ruch', []]);
});

it('gdy ruch nie jest potrzebny, odpowiedź przychodzi raz', async () => {
  const { pytaj } = await liczydlo();
  pytaj('belka', kopia());
  watki.liczacy().oddaj(() => samaProba(2));

  expect(opis()).toEqual(['próba, bez ruchu']);
});

it('obliczenie, które dwa razy wywróci się po próbie, oddaje próbę bez filmu, a następna belka dostaje nowy wątek', async () => {
  const { pytaj } = await liczydlo();
  const [belka, nastepna] = [kopia(), kopia()];
  pytaj('belka', belka);

  for (let i = 0; i < 2; i++) {
    watki.liczacy().oddajKawalek(() => PEKA);
    watki.liczacy().wywrocSie();
  }

  expect(opis()).toEqual(['próba, bez ruchu', 'próba, awaria']);
  expect(wyniki[1]?.proba).toBe(wyniki[0]?.proba);
  pytaj('belka', nastepna);

  expect([watki.liczacy().dostarczone.map((z) => z.projekt), watki.zywe().length]).toEqual([[nastepna], 1]);
});

it('awaria nie jest odpowiedzią na zawsze: ta sama belka zapytana drugi raz liczy się od nowa, także gdy kod wątku się nie wczytał', async () => {
  const { pytaj } = await liczydlo();
  const belka = kopia();
  pytaj('belka', belka);
  watki.ostatni().niePobierzKodu();
  watki.ostatni().niePobierzKodu();

  expect(opis()).toEqual(['bez próby, awaria']);
  pytaj('belka', belka);
  watki.liczacy().oddaj(() => samaProba(2));

  expect(opis()).toEqual(['bez próby, awaria', 'próba, bez ruchu']);
});
