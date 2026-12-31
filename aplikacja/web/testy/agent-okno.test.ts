import type { Tresc } from '@strzemie/dokumenty';
import type { Odpowiedz, Polecenie } from '@strzemie/narzedzia/okno';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { wykonaj } from '../src/agent/okno.ts';
import { nowaBelka, otworzZapisany, useZapis, zapisz } from '../src/api/zapis.ts';
import { dokument } from '../src/stan/dokument.ts';
import { otworzProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';

interface Wpis {
  id: string;
  rewizja: number;
  projekt: Tresc;
}

let baza: Map<string, Wpis>;

let wTrakcie: { zanimOdpowie: RegExp; zrob: () => void } | null;

const wpis = ({ id, rewizja, projekt }: Wpis) => ({ id, rewizja, nazwa: projekt.nazwa, zmieniono: '2026-12-30T00:00:00Z', projekt });

async function serwer(adres: string, { method = 'GET', body }: RequestInit = {}): Promise<Response> {
  const id = adres.split('/')[3];

  if (wTrakcie?.zanimOdpowie.test(`${method} ${adres}`)) {
    const { zrob } = wTrakcie;
    wTrakcie = null;
    zrob();
  }

  if (method === 'GET') return Response.json(id ? wpis(baza.get(id)!) : [...baza.values()].map(wpis));
  const { projekt } = JSON.parse(String(body)) as { projekt: Tresc };
  const nowy = { id: id ?? `p${baza.size + 1}`, rewizja: (baza.get(id ?? '')?.rewizja ?? 0) + 1, projekt };
  baza.set(nowy.id, nowy);

  return Response.json(wpis(nowy));
}

const zlec = (polecenie: Polecenie): Promise<Odpowiedz> => wykonaj({ kto: 'Próba', wazneDo: Date.now() + 15_000, polecenie });

async function wersja(): Promise<string> {
  const m = await zlec({ co: 'migawka' });

  if (m.stan !== 'migawka') throw new Error('Okno nie oddało dokumentu.');

  return m.wersja;
}

const wysokosc = (h: number): void => {
  zmienProjekt((p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 300, h } }));
  zakonczGest();
};

const zapisane = (): string[] => [...baza.values()].map(({ projekt }) => `${projekt.nazwa} ${(projekt as Projekt).przekroj.h}`);

beforeEach(() => {
  baza = new Map();
  wTrakcie = null;
  vi.stubGlobal('fetch', serwer);
  vi.stubGlobal('document', { visibilityState: 'visible' });
  otworzProjekt({ ...nowyProjekt(), nazwa: 'Belka człowieka' }, null, true);
  useZapis.setState({ konflikt: null, brak: null });
});

afterEach(() => vi.unstubAllGlobals());

const OTWARCIA = { otworz: { co: 'otworz', tresc: { ...nowyProjekt(), nazwa: 'Belka agenta' }, opis: 'nowa belka' }, otworzZapisany: { co: 'otworzZapisany', id: 'p1' } } as const;

it.each(['otworz', 'otworzZapisany'] as const)('zmiana człowieka w chwili, gdy agent robi %s, zostaje na ekranie, a agent dostaje konflikt', async (co) => {
  wysokosc(500);
  await zapisz();
  const przed = await wersja();
  wTrakcie = { zanimOdpowie: /^GET/, zrob: () => wysokosc(777) };
  expect(await zlec({ ...OTWARCIA[co], wersja: przed })).toMatchObject({ stan: 'konflikt' });
  expect(dokument().tresc).toMatchObject({ nazwa: 'Belka człowieka', przekroj: { h: 777 } });
  await zapisz();
  expect(zapisane()).toEqual(['Belka człowieka 777']);
});

it('zmiana człowieka w chwili, gdy sam otwiera coś innego, trafia na listę razem z poprzednim dokumentem', async () => {
  wysokosc(500);
  await zapisz();

  for (const [h, otworz] of [[777, nowaBelka], [888, () => otworzZapisany('p1')]] as const) {
    const { nazwa } = dokument().tresc;
    wTrakcie = { zanimOdpowie: /^GET/, zrob: () => wysokosc(h) };
    await otworz();
    expect(zapisane()).toContain(`${nazwa} ${h}`);
  }
});

it('gdy bieżącego dokumentu nie da się zapisać, agent niczego nie otwiera', async () => {
  wysokosc(500);
  vi.stubGlobal('fetch', async () => { throw new TypeError('brak sieci'); });
  expect(await zlec({ ...OTWARCIA.otworz, wersja: await wersja() })).toMatchObject({ stan: 'odmowa', powod: expect.stringContaining('nie udało się zapisać') });
  expect(dokument().tresc.nazwa).toBe('Belka człowieka');
});
