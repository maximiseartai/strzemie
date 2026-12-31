import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Pochodzenie } from '@strzemie/dokumenty';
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

const numer = (n: number): string => `stan-numer-${n}`;

const zPrzodkami = (n: number, ...przodkowie: number[]): Pochodzenie => ({ odmiana: numer(n), przodkowie: przodkowie.map(numer) });

const nazwany = (nazwa: string) => ({ ...nowyProjekt(), nazwa });

describe('zapis projektów', () => {
  it('oddaje ten sam projekt po ponownym otwarciu bazy', async () => {
    const { id } = await dodaj();
    magazyn.zamknij();
    magazyn = otworzMagazyn(baza());
    const odczyt = await (await wyslij('GET', `/projekty/${id}`)).json();
    expect(odczyt).toMatchObject({ id, rewizja: 1, projekt: nowyProjekt() });
  });

  it('stary układ z siłą za końcem pręta otwiera się z bazy razem z listą poprawek', async () => {
    const rama = zbudujGotowy('ramaPortalowa');
    const [pret] = rama.prety;
    const stary = { ...rama, obciazenia: [{ id: 'dawna', nazwa: 'Regał', przypadek: rama.przypadki[0]?.id ?? '', rodzaj: 'sila' as const, prety: [pret?.id ?? ''], x: 900, P: 5, kat: 0 }] };
    const { id } = magazyn.dodaj(stary);
    const odczyt = await (await wyslij('GET', `/projekty/${id}`)).json();

    expect(odczyt).toMatchObject({ projekt: { ...rama, obciazenia: [] }, zmiany: [expect.stringContaining('Usunięto obciążenie Regał')] });
    expect((await wyslij('POST', '/projekty', { projekt: stary })).status).toBe(400);
  });

  it('nie nadpisuje zmiany zapisanej w innym oknie i odsyła nowszą wersję', async () => {
    const { id } = await dodaj();
    const pierwsza = await wyslij('PUT', `/projekty/${id}`, { rewizja: 1, projekt: { ...nowyProjekt(), nazwa: 'Okno 1' } });
    expect(await pierwsza.json()).toMatchObject({ rewizja: 2, nazwa: 'Okno 1' });
    const druga = await wyslij('PUT', `/projekty/${id}`, { rewizja: 1, projekt: { ...nowyProjekt(), nazwa: 'Okno 2' } });
    expect(druga.status).toBe(409);
    expect(await druga.json()).toMatchObject({ aktualny: { rewizja: 2, nazwa: 'Okno 1' } });
  });

  it('ten sam nowy projekt wysłany drugi raz nie staje się drugim wpisem, a po usunięciu dostaje nowy numer', async () => {
    const id = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const wyslijNowy = (nazwa: string) => wyslij('POST', '/projekty', { id, projekt: { ...nowyProjekt(), nazwa } });
    expect(await (await wyslijNowy('Garaż')).json()).toMatchObject({ id, rewizja: 1 });
    const druga = await wyslijNowy('Garaż z drugiej karty');
    expect(druga.status).toBe(409);
    expect(await druga.json()).toMatchObject({ aktualny: { id, rewizja: 1, nazwa: 'Garaż' } });
    await wyslij('DELETE', `/projekty/${id}`);
    const poUsunieciu = (await (await wyslijNowy('Garaż od nowa')).json()) as { id: string };
    expect(poUsunieciu.id).not.toBe(id);
    await wyslij('POST', `/projekty/${id}/przywroc`);
    expect(magazyn.lista().map((w) => w.nazwa).toSorted()).toEqual(['Garaż', 'Garaż od nowa']);
    expect((await wyslij('POST', '/projekty', { id: '../projekty', projekt: nowyProjekt() })).status).toBe(400);
  });

  it('numer stanu rozstrzyga, czyja jest wersja na liście, a zapis starszego programu jest obcy', async () => {
    const id = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';

    const zapisz = async (rewizja: number, nazwa: string, pochodzenie?: Pochodzenie) => {
      const o = await wyslij('PUT', `/projekty/${id}`, { rewizja, projekt: nazwany(nazwa), pochodzenie });
      const { rewizja: nowa, nowszy, aktualny } = (await o.json()) as { rewizja?: number; nowszy?: { nazwa: string }; aktualny?: { nazwa: string } };

      return [o.status, nowa ?? (nowszy ? `jest w nowszej: ${nowszy.nazwa}` : `obca: ${aktualny!.nazwa}`)];
    };

    await wyslij('POST', '/projekty', { id, projekt: nazwany('A'), pochodzenie: zPrzodkami(1) });
    expect(await zapisz(1, 'B', zPrzodkami(2, 1))).toEqual([200, 2]);
    expect(await zapisz(1, 'B', zPrzodkami(2, 1))).toEqual([200, 2]);
    expect(await zapisz(1, 'C', zPrzodkami(3, 1, 2))).toEqual([200, 3]);
    expect(await zapisz(1, 'B', zPrzodkami(2, 1))).toEqual([200, 'jest w nowszej: C']);
    expect(await zapisz(1, 'B', zPrzodkami(4, 1))).toEqual([409, 'obca: C']);
    expect(await zapisz(1, 'C', zPrzodkami(5, 1))).toEqual([200, 3]);
    expect(await zapisz(3, 'Ze starszego programu')).toEqual([200, 4]);
    expect(await zapisz(3, 'D', zPrzodkami(6, 1, 2, 3))).toEqual([409, 'obca: Ze starszego programu']);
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
