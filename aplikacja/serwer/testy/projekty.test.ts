import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nowyProjekt } from '@strzemie/silnik';
import { zbudujGotowy } from '@strzemie/uklady';
import { utworzApi } from '../src/api.ts';
import { otworzMagazyn, type Magazyn } from '../src/baza.ts';

let katalog: string;
let magazyn: Magazyn;
const baza = () => join(katalog, 'test.db');

beforeEach(() => {
  katalog = mkdtempSync(join(tmpdir(), 'strzemie-'));
  magazyn = otworzMagazyn(baza());
});
afterEach(() => {
  magazyn.zamknij();
  rmSync(katalog, { recursive: true });
});

const wyslij = (metoda: string, sciezka: string, tresc?: unknown, naglowki: Record<string, string> = {}) =>
  utworzApi(magazyn).request(`http://localhost${sciezka}`, {
    method: metoda,
    ...(tresc === undefined ? {} : { body: JSON.stringify(tresc) }),
    headers: { 'content-type': 'application/json', ...naglowki },
  });
const dodaj = async () => (await wyslij('POST', '/projekty', { projekt: nowyProjekt() })).json() as Promise<{ id: string; rewizja: number }>;

describe('zapis projektów', () => {
  it('oddaje ten sam projekt po ponownym otwarciu bazy', async () => {
    const { id } = await dodaj();
    magazyn.zamknij();
    magazyn = otworzMagazyn(baza());
    const odczyt = await (await wyslij('GET', `/projekty/${id}`)).json();
    expect(odczyt).toMatchObject({ id, rewizja: 1, projekt: nowyProjekt() });
  });

  it('nie nadpisuje zmiany zapisanej w innym oknie i odsyła nowszą wersję', async () => {
    const { id } = await dodaj();
    const pierwsza = await wyslij('PUT', `/projekty/${id}`, { rewizja: 1, projekt: { ...nowyProjekt(), nazwa: 'Okno 1' } });
    expect(await pierwsza.json()).toMatchObject({ rewizja: 2, nazwa: 'Okno 1' });
    const druga = await wyslij('PUT', `/projekty/${id}`, { rewizja: 1, projekt: { ...nowyProjekt(), nazwa: 'Okno 2' } });
    expect(druga.status).toBe(409);
    expect(await druga.json()).toMatchObject({ aktualny: { rewizja: 2, nazwa: 'Okno 1' } });
  });

  it('przyjmuje konstrukcję z prętów obok belek i oddaje ją taką samą', async () => {
    await dodaj();
    const rama = zbudujGotowy('ramaPortalowa');
    const { id } = (await (await wyslij('POST', '/projekty', { projekt: rama })).json()) as { id: string };
    expect(await (await wyslij('GET', `/projekty/${id}`)).json()).toMatchObject({ rewizja: 1, nazwa: rama.nazwa, projekt: rama });
    expect(await (await wyslij('GET', '/projekty')).json()).toHaveLength(2);
    const urwana = { ...rama, prety: rama.prety.map((p, i) => (i === 0 ? { ...p, do: 'nie ma takiego' } : p)) };
    expect((await wyslij('PUT', `/projekty/${id}`, { rewizja: 1, projekt: urwana })).status).toBe(400);
  });

  it('usuwa z listy i pozwala cofnąć usunięcie', async () => {
    const { id } = await dodaj();
    expect((await wyslij('DELETE', `/projekty/${id}`)).status).toBe(204);
    expect(await (await wyslij('GET', '/projekty')).json()).toEqual([]);
    expect((await wyslij('GET', `/projekty/${id}`)).status).toBe(404);
    expect((await wyslij('POST', `/projekty/${id}/przywroc`)).status).toBe(204);
    expect(await (await wyslij('GET', '/projekty')).json()).toHaveLength(1);
  });
});

describe('granica serwera', () => {
  it('odrzuca projekt z ujemną wysokością i wskazuje pole', async () => {
    const zly = nowyProjekt();
    zly.przekroj = { ksztalt: 'prostokat', b: 300, h: -500 };
    const o = await wyslij('POST', '/projekty', { projekt: zly });
    expect(o.status).toBe(400);
    expect(await o.json()).toMatchObject({ pola: [{ sciezka: 'projekt.przekroj.h' }] });
  });

  it('odrzuca zapytania spod obcej nazwy hosta i dane wysłane jako zwykły tekst', async () => {
    expect((await utworzApi(magazyn).request('http://obca-strona.example/projekty')).status).toBe(403);
    const tekst = await wyslij('POST', '/projekty', { projekt: nowyProjekt() }, { 'content-type': 'text/plain' });
    expect(tekst.status).toBe(400);
    expect(magazyn.lista()).toEqual([]);
  });
});
