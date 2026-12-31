import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import * as powiadomienia from '../src/api/powiadomienia.tsx';
import { nowaBelka, usunZListy, useZapis, zapisz, zapiszJako } from '../src/api/zapis.ts';
import { otworzProjekt, useProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';

interface Wpis { id: string; rewizja: number; projekt: Projekt }
/** Serwer w pamięci, z numerem rewizji i konfliktem jak prawdziwy. */
let baza: Map<string, Wpis>;
/** Zatrzymuje zapisy, które już wyszły, dopóki test ich nie puści. */
let bramka: Promise<void> | null;
let wyslane: number;

const json = (tresc: unknown, status = 200) => new Response(JSON.stringify(tresc), { status });
const wpis = ({ id, rewizja, projekt }: Wpis) => ({ id, rewizja, nazwa: projekt.nazwa, zmieniono: '2026-12-30T00:00:00Z', projekt });

async function serwer(adres: string, { method = 'GET', body }: RequestInit = {}): Promise<Response> {
  const id = adres.split('/')[3];
  const dane = body ? (JSON.parse(body as string) as { rewizja?: number; projekt: Projekt }) : null;
  if (method === 'GET') return json([...baza.values()].map(wpis));
  if (method === 'DELETE') return baza.delete(id!) ? new Response(null, { status: 204 }) : json({}, 404);
  wyslane++;
  await bramka;
  const stary = id ? baza.get(id) : undefined;
  if (id && !stary) return json({}, 404);
  if (stary && stary.rewizja !== dane!.rewizja) return json({ aktualny: wpis(stary) }, 409);
  const nowy = { id: id ?? `p${baza.size + 1}`, rewizja: (stary?.rewizja ?? 0) + 1, projekt: dane!.projekt };
  baza.set(nowy.id, nowy);
  return json(wpis(nowy), id ? 200 : 201);
}

/** Zapis w toku: żądanie wyszło, odpowiedzi jeszcze nie ma. */
async function zacznijZapis(): Promise<() => Promise<void>> {
  let pusc = () => {};
  bramka = new Promise((r) => { pusc = r; });
  const trwa = zapisz();
  await vi.waitFor(() => expect(wyslane).toBe(1));
  return () => { pusc(); return trwa; };
}

const zmien = (nazwa: string) => { zmienProjekt((p) => ({ ...p, nazwa })); zakonczGest(); };

beforeEach(() => {
  baza = new Map();
  bramka = null;
  wyslane = 0;
  vi.stubGlobal('fetch', serwer);
  otworzProjekt(nowyProjekt(), null);
  useZapis.setState({ konflikt: null, brak: null });
});
afterEach(() => vi.unstubAllGlobals());

it('nie zapisuje belki, której nikt nie zmienił', async () => {
  await zapisz();
  expect(baza.size).toBe(0);
});

it('zapis, który kończy się po otwarciu innej belki, nie podmienia jej wpisu', async () => {
  zmien('Pierwsza');
  const dokoncz = await zacznijZapis();
  otworzProjekt(nowyProjekt(), null);
  await dokoncz();
  expect(useProjekt.getState().zrodlo).toBeNull();
  zmien('Druga');
  await zapisz();
  expect([...baza.values()].map((w) => w.projekt.nazwa)).toEqual(['Pierwsza', 'Druga']);
});

it('zmiana zrobiona w trakcie zapisu trafia do tego samego wpisu', async () => {
  zmien('A');
  const dokoncz = await zacznijZapis();
  zmien('B');
  await Promise.all([dokoncz(), zapisz()]);
  expect([...baza.values()]).toMatchObject([{ rewizja: 2, projekt: { nazwa: 'B' } }]);
});

it('nowa belka zapisuje poprzednią i nie bierze zajętej nazwy', async () => {
  await nowaBelka();
  const startowa = useProjekt.getState().projekt.nazwa;
  zmienProjekt((p) => ({ ...p, ciezarWlasny: !p.ciezarWlasny }));
  await nowaBelka();
  expect([...baza.values()].map((w) => w.projekt.nazwa)).toEqual([startowa]);
  expect(useProjekt.getState().projekt.nazwa).toBe(`${startowa} 2`);
});

it('usunięta otwarta belka nie wraca przy następnym zapisie', async () => {
  zmien('Do kosza');
  await zapisz();
  await usunZListy(wpis([...baza.values()][0]!));
  await zapisz();
  expect(baza.size).toBe(0);
  expect(useProjekt.getState().zrodlo).toBeNull();
});

it('kopia bez serwera nie powstaje, mówi o tym i zostawia otwartą belkę bez zmian', async () => {
  const powiadom = vi.spyOn(powiadomienia, 'powiadom');
  zmien('Belka');
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('brak sieci')));
  expect(await zapiszJako('Belka (kopia)')).toBe('nie wiadomo');
  expect(powiadom).toHaveBeenCalledWith(expect.objectContaining({ tytul: 'Nie wiadomo, czy kopia się zapisała' }));
  expect(useProjekt.getState().projekt.nazwa).toBe('Belka');
  vi.stubGlobal('fetch', serwer);
  expect(await zapiszJako('Belka (kopia)')).toBe('kopia na ekranie');
  expect([...baza.values()].map((w) => w.projekt.nazwa)).toEqual(['Belka (kopia)']);
});

it('zmiana zrobiona w trakcie zapisywania kopii zostaje, a kopia dostaje swoją nazwę', async () => {
  zmien('A');
  const zapis = Promise.withResolvers<void>();
  bramka = zapis.promise;
  const kopia = zapiszJako('A (kopia)');
  await vi.waitFor(() => expect(wyslane).toBe(1));
  zmienProjekt((p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 300, h: 777 } }));
  zapis.resolve();
  expect(await kopia).toBe('zapisano, a na ekranie co innego');
  expect(useProjekt.getState().projekt).toMatchObject({ nazwa: 'A (kopia)', przekroj: { h: 777 } });
  await zapisz();
  expect([...baza.values()].at(-1)).toMatchObject({ projekt: { nazwa: 'A (kopia)', przekroj: { h: 777 } } });
});
