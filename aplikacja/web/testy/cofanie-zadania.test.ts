import { beforeEach, expect, it, vi } from 'vitest';
import { projektStartowy, type Projekt } from '@strzemie/silnik';

import { kopiaZ, otworzZadanie, przywrocZadanie, usePrzemieszczenia, zakonczZmiane, zmienZadanie } from '../src/przemieszczenia/stan.ts';
import { zadanieZ, type Zadanie } from '../src/przemieszczenia/zadania.ts';
import { cofnijNaEkranie } from '../src/stan/dokument.ts';
import { useHistoriaZadania } from '../src/stan/historia-zadania.ts';
import { otworzProjekt, useProjekt, zmienProjekt } from '../src/stan/projekt.ts';

const { krok, mozna, naZmiane } = useHistoriaZadania.getState();

const moja = (): Projekt => useProjekt.getState().projekt;

const zmienione = (): Zadanie | null => kopiaZ(usePrzemieszczenia.getState(), moja());

const naEkranie = (): Zadanie => zmienione() ?? zadanieZ(moja());

const naZewnatrz = (): number | null => naEkranie().temperatury?.naZewnatrz ?? null;

const wpisujesz = (...stopnie: readonly number[]): void => {
  for (const s of stopnie) zmienZadanie((z) => ({ ...z, temperatury: { naZewnatrz: s, wSrodku: 20, montaz: 10 } }), 't-naZewnatrz');
  zakonczZmiane();
};

function cofasz(): void {
  if (!krok('cofnij')) cofnijNaEkranie();
}

beforeEach(() => {
  otworzProjekt(projektStartowy(), null);
  otworzZadanie('moja');
});

it('cofnięcie pierwszej zmiany wraca do zadania z listy, a ponowienie oddaje zmianę', () => {
  otworzZadanie('belka');
  wpisujesz(-20);
  const zmiana = zmienione();

  expect(krok('cofnij')).toBe(true);
  expect(zmienione()).toBeNull();
  expect(krok('cofnij')).toBe(false);

  expect(krok('ponow')).toBe(true);
  expect(zmienione()).toBe(zmiana);
});

it('„Przywróć dane” to jeden krok, a Cofnij oddaje to, co było', () => {
  wpisujesz(-5);
  wpisujesz(-20);
  przywrocZadanie();
  expect(zmienione()).toBeNull();
  krok('cofnij');

  expect(naZewnatrz()).toBe(-20);
});

it('cofasz temperaturę, zaczynasz wpisywać inną i wracasz do tego, co było: Ponów dalej oddaje cofniętą', () => {
  wpisujesz(-5);
  wpisujesz(-20);
  krok('cofnij');
  wpisujesz(-7, -5);

  expect(mozna('ponow')).toBe(true);
  krok('ponow');
  expect(naZewnatrz()).toBe(-20);
});

it('wpisujesz tę samą liczbę, która stała: Cofnij nie dostaje pustego kroku', () => {
  wpisujesz(-5);
  wpisujesz(-20, -5);
  krok('cofnij');

  expect(naZewnatrz()).toBeNull();
});

it('wracasz w tym samym wpisie do danych z listy: nie ma czego cofać ani przywracać', () => {
  const { temperatury } = naEkranie();

  for (const t of [{ naZewnatrz: -20, wSrodku: 20, montaz: 10 }, temperatury]) zmienZadanie((z) => ({ ...z, temperatury: t }), 't-naZewnatrz');
  zakonczZmiane();

  expect(zmienione()).toBeNull();
  expect(mozna('cofnij')).toBe(false);
});

it('zmieniasz zadanie, potem belkę, i cofasz: wraca belka, a z nią jej zadanie', () => {
  wpisujesz(-5);
  const przed = moja();
  const przyciskCofnij = vi.fn(() => mozna('cofnij'));
  const koniec = naZmiane(przyciskCofnij);

  zmienProjekt((p) => ({ ...p, nazwa: 'Inna' }));
  koniec();
  expect(przyciskCofnij).toHaveLastReturnedWith(false);
  cofasz();

  expect(moja()).toBe(przed);
  expect(naZewnatrz()).toBe(-5);
});

it('zmieniasz zadanie, belkę i znów zadanie, a potem cofasz: na ekranie nie staje zadanie z poprzedniej belki', () => {
  wpisujesz(-5);
  zmienProjekt((p) => ({ ...p, nazwa: 'Inna' }));
  wpisujesz(-20);
  krok('cofnij');

  expect(naEkranie().uklad.nazwa).toBe('Inna');
  expect(naZewnatrz()).toBeNull();
});
