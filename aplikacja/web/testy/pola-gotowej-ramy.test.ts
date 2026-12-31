import { zJson, type Json } from '@strzemie/edycja/json';
import { przesunWezel, wezel } from '@strzemie/edycja/uklad';
import { zbudujZaczatek, zmienZaczatek } from '@strzemie/edycja/zaczatki';
import { odczytajJson } from '@strzemie/silnik/granica';
import type { Uklad } from '@strzemie/uklady';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { wykonaj } from '../src/agent/okno.ts';
import * as powiadomienia from '../src/api/powiadomienia.tsx';
import { otworzPlik, otworzZapisany, zapisz } from '../src/api/zapis.ts';
import { cofnijNaEkranie, dokument, otworzTresc, ponowNaEkranie, zakoncz, zmienNazwe } from '../src/stan/dokument.ts';
import { useUklad, zakonczGestUkladu, zmienUklad } from '../src/stan/uklad.ts';
import { polaNaEkranie } from './pola-na-ekranie.ts';

const ID = 'rama';

const zZapis = z.object({ projekt: zJson });

function przezJson<T>(schemat: z.ZodType<T>, tekst: string): T {
  const w = odczytajJson(schemat, tekst);

  if (!w.ok) throw new Error(w.powod);

  return w.dane;
}

const pola = (): Record<string, string> => Object.fromEntries(polaNaEkranie());

const PO_ZMIANIE = { Rozpiętość: '8', 'Wysokość słupa': '4', 'Kalenica nad okapem': '0', Śnieg: '20', Wiatr: '3' };

function wpisujesz(zmiana: (u: Uklad) => Uklad): void {
  zmienUklad(zmiana, 'pole');
  zakonczGestUkladu();
}

let naSerwerze: Json = null;

function serwer(adres: string, { method = 'GET', body = '' }: { readonly method?: string; readonly body?: string } = {}): Promise<Response> {
  if (method !== 'GET') naSerwerze = przezJson(zZapis, body).projekt;
  const wpis = { id: ID, rewizja: 1, nazwa: 'Rama', zmieniono: '2026-12-31T00:00:00Z', projekt: naSerwerze };

  return Promise.resolve(Response.json(adres.endsWith('/projekty') && method === 'GET' ? [wpis] : wpis, { status: method === 'POST' ? 201 : 200 }));
}

const zlec = (polecenie: Parameters<typeof wykonaj>[0]['polecenie']) => wykonaj({ kto: 'Próba', wazneDo: Date.now() + 15_000, polecenie });

beforeEach(() => {
  vi.stubGlobal('document', { visibilityState: 'visible' });
  vi.stubGlobal('fetch', serwer);
  vi.spyOn(powiadomienia, 'powiadom').mockReturnValue({ bezPrzycisku: () => undefined });
  otworzTresc(zbudujZaczatek('rama'), null);
  wpisujesz((u) => zmienZaczatek(u, 'rozpietosc', 8));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('zmieniasz rozpiętość i cofasz: pola zostają i pokazują, co było, a Ponów oddaje zmianę', () => {
  expect(pola()).toEqual(PO_ZMIANIE);
  cofnijNaEkranie();
  expect(pola()).toEqual({ ...PO_ZMIANIE, Rozpiętość: '6' });
  ponowNaEkranie();
  expect(pola()).toEqual(PO_ZMIANIE);
});

it('zapisana rama otwarta z listy, także w drugim oknie, ma swoje pola', async () => {
  await zapisz();
  otworzTresc(zbudujZaczatek('luk'), null);
  await otworzZapisany(ID);

  expect(dokument().zrodlo).toMatchObject({ id: ID });
  expect(pola()).toEqual(PO_ZMIANIE);
});

it('rama z pliku ma swoje pola', async () => {
  const plik = new File([JSON.stringify(dokument().tresc)], 'rama.json');
  otworzTresc(zbudujZaczatek('luk'), null);
  await otworzPlik(plik);

  expect(pola()).toEqual(PO_ZMIANIE);
});

it('nowa nazwa, od człowieka albo od agenta, nie zabiera pól', async () => {
  zmienNazwe('Hala');
  zakoncz();
  expect(pola()).toEqual(PO_ZMIANIE);

  const m = await zlec({ co: 'migawka' });

  if (m.stan !== 'migawka') throw new Error('Okno nie oddało dokumentu.');
  await zlec({ co: 'zapisz', wersja: m.wersja, tresc: przezJson(zJson, JSON.stringify({ ...dokument().tresc, nazwa: 'Hala agenta' })), opis: 'nazwa' });
  expect(useUklad.getState().uklad).toMatchObject({ nazwa: 'Hala agenta', agent: [{ kto: 'Próba' }] });
  expect(pola()).toEqual(PO_ZMIANIE);
});

it('przesunięty węzeł zabiera pola, bo to już nie wzór, a Cofnij je oddaje', () => {
  wpisujesz((u) => przesunWezel(u, 'A', { ...wezel(u, 'A'), x: -0.5 }));
  expect(pola()).toEqual({});
  cofnijNaEkranie();
  expect(pola()).toEqual(PO_ZMIANIE);
});
