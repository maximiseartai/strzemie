import { liczySieWTle, policzPoprawki } from '@strzemie/edycja/rama-po-rysach';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { opisUgieciaRygla, ugiecieRygla } from '@strzemie/edycja/ugiecie-rygla';
import { wymagane } from '@strzemie/silnik/wspolne';
import type { Projekt, Sprawdzenie, WynikAnalizy } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analizaProjektu } from '../src/stan/analiza.ts';
import { useProjekt } from '../src/stan/projekt.ts';
import { otworzUklad, useUklad, zamknijElement } from '../src/stan/uklad.ts';
import { otworzRygiel } from '../src/uklad/otwarty-pret.ts';
import type { UmowaPoprawek } from '../src/uklad/poprawki.ts';
import { UgieciePreta } from '../src/uklad/Ruchy.tsx';
import { ramaZelbetowa } from './ramy-zelbetowe.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, strona } from './strona-w-pamieci.ts';

const RYGIEL = 'R1.1';

const NAPISY = { nowa: 'liczy się nowa', poprzednia: 'To jest jeszcze poprzednia liczba', bezRys: 'na razie momenty są z ramy bez rys' } as const;

const watki = reczneWatki<UmowaPoprawek['pytanie'], UmowaPoprawek['odpowiedz']>();

const duza = (naRyglachKNm = 20): Uklad => ramaZelbetowa({ naw: 2, kondygnacji: 4, naRyglachKNm });

const przezWatek = (): void => naEkranie(() => watki.liczacy().oddaj(({ u }) => structuredClone(policzPoprawki(structuredClone(u)))));

const wywrocDwaRazy = (): void => [1, 2].forEach(() => naEkranie(() => watki.liczacy().wywrocSie()));

function ugiecie(w: WynikAnalizy): Sprawdzenie {
  if (!w.ok) throw new Error(w.uwagi.map((q) => q.tresc).join(' '));

  return wymagane(w.analiza.sprawdzenia.find((s) => s.id.startsWith('sgu-ugiecie-')), 'warunek ugięcia');
}

const zapytajORame = (belka: Projekt): void => void useUklad.getState().pret?.wTle?.dolicz(belka);

function otworzBelke(u: Uklad): Projekt {
  otworzUklad(u);
  otworzRygiel(RYGIEL);

  return useProjekt.getState().projekt;
}

function pokaz(u: Uklad) {
  otworzUklad(u);
  const ekran = strona(UgieciePreta);
  ekran.pokaz({ u, id: RYGIEL });

  return ekran;
}

const zGrubszymiPretami = (belka: Projekt): Projekt => ({ ...belka, zbrojenie: { ...belka.zbrojenie, prety: belka.zbrojenie.prety.map((g) => ({ ...g, srednica: 28 })) } });

beforeEach(watki.podstaw);

afterEach(() => {
  while (watki.czekaja().length > 0) wywrocDwaRazy();
  zamknijElement();
  useUklad.setState({ uklad: null });
  vi.unstubAllGlobals();
});

describe('rama po zarysowaniu w tle', () => {
  it('liczba z wątku jest tą samą liczbą co policzona na miejscu', () => {
    const u = duza();
    const rygiel = rygielRamy(u, RYGIEL);
    const zWatku = structuredClone(policzPoprawki(structuredClone(u)));

    expect(ugiecie(rygiel.policz(rygiel.poczatek, undefined, () => ({ poprawki: zWatku, stan: 'aktualne' })))).toEqual(ugiecie(rygiel.policz(rygiel.poczatek)));
  });

  it('w trakcie rachunku daje znak przy każdym pręcie i każdym przypadku, a liczby są te same', () => {
    const u = duza();
    const poKroku = vi.fn<() => void>();

    expect(policzPoprawki(u, poKroku)).toEqual(policzPoprawki(u));
    expect(poKroku.mock.calls.length).toBeGreaterThan(u.prety.length + 2 * u.przypadki.length);
  });

  it('mała rama liczy się od razu i nie budzi wątku', () => {
    const przed = watki.wszystkie.length;
    const belka = otworzBelke(ramaZelbetowa({ naw: 2, kondygnacji: 2 }));
    zapytajORame(belka);

    expect(ugiecie(analizaProjektu(belka)).nazwa).not.toContain(NAPISY.nowa);
    expect(watki.wszystkie).toHaveLength(przed);
  });

  it('otwarty rygiel ma od razu liczbę z podpisem, a po odpowiedzi wątku pełny wynik bez podpisu', () => {
    const u = duza();
    const belka = otworzBelke(u);
    zapytajORame(belka);
    const naRazie = ugiecie(analizaProjektu(belka));

    expect(naRazie.nazwa).toContain(NAPISY.nowa);
    expect(naRazie.opis).toContain(NAPISY.bezRys);
    przezWatek();

    const rygiel = rygielRamy(u, RYGIEL);
    const gotowe = ugiecie(analizaProjektu(belka));

    expect(gotowe.nazwa).not.toContain(NAPISY.nowa);
    expect(gotowe).toEqual(ugiecie(rygiel.policz(rygiel.poczatek)));
    expect(gotowe.wartosc).not.toBe(naRazie.wartosc);
  });

  it('po zmianie prętów stoi poprzednia liczba, aż przyjdzie nowa', () => {
    const belka = otworzBelke(duza());
    zapytajORame(belka);
    przezWatek();
    const zmieniona = zGrubszymiPretami(belka);
    zapytajORame(zmieniona);

    expect(ugiecie(analizaProjektu(zmieniona)).opis).toContain(NAPISY.poprzednia);
    przezWatek();
    expect(ugiecie(analizaProjektu(zmieniona)).nazwa).not.toContain(NAPISY.nowa);
  });

  it('inna rama z tymi samymi nazwami prętów nie dostaje liczby z poprzedniej', () => {
    zapytajORame(otworzBelke(duza()));
    przezWatek();
    zamknijElement();
    const belka = otworzBelke(duza(5));

    expect(ugiecie(analizaProjektu(belka)).opis).toContain(NAPISY.bezRys);
  });

  it('gdy wątek padł dwa razy, zostaje liczba z momentów bez rys i nic już nie mówi, że się liczy', () => {
    const u = duza();
    const belka = otworzBelke(u);
    zapytajORame(belka);
    wywrocDwaRazy();

    expect(liczySieWTle(u)).toBe(false);
    expect(ugiecie(analizaProjektu(belka)).nazwa).not.toContain(NAPISY.nowa);
    expect(ugiecie(analizaProjektu(belka)).opis).toContain('nie udało się dokończyć, więc momenty są z ramy bez rys');
  });
});

describe('ugięcie zaznaczonego rygla', () => {
  it('przy pierwszym liczeniu mówi, że się liczy, a potem podaje liczbę z rysami', () => {
    const u = duza();
    const ekran = pokaz(u);

    expect(ekran.tekst()).toBe('Liczy się ugięcie po latach.');
    przezWatek();
    expect(ekran.tekst()).toContain(opisUgieciaRygla(wymagane(ugiecieRygla(u, RYGIEL), 'ugięcie')));
    ekran.zamknij();
  });

  it('po zmianie obciążenia trzyma poprzednią liczbę ze zdaniem, że liczy się nowa', () => {
    const ekran = pokaz(duza());
    przezWatek();
    const poprzednie = ekran.tekst();
    ekran.pokaz({ u: duza(12), id: RYGIEL });

    expect(ekran.tekst()).toBe(`Liczy się nowe ugięcie. Niżej jest jeszcze poprzednie.${poprzednie}`);
    przezWatek();
    expect(ekran.tekst()).not.toContain('Liczy się');
    expect(ekran.tekst()).not.toBe(poprzednie);
    ekran.zamknij();
  });

  it('gdy wątek padł dwa razy, podaje liczbę i pisze, że momenty są bez rys', () => {
    const ekran = pokaz(duza());
    wywrocDwaRazy();

    expect(ekran.tekst()).toContain('Momenty są z ramy bez rys.');
    expect(ekran.tekst()).toContain('Nie udało się policzyć ramy po zarysowaniu. Każda zmiana ramy liczy ją od nowa.');
    ekran.zamknij();
  });
});
