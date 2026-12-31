import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nowyProjekt } from '@strzemie/silnik';
import { csvNaRekordy, jsonNaZestaw } from '@strzemie/zestaw';
import type { Hono } from 'hono';
import { utworzApi } from '../src/api.ts';
import { otworzMagazyn, type Magazyn, type WpisZestawu } from '../src/baza.ts';
import { limitCzasu } from '../../../pakiety/silnik/testy/szybkosc.ts';

let katalog: string;
let magazyn: Magazyn;
let api: Hono;
const baza = () => join(katalog, 'test.db');

beforeEach(() => {
  katalog = mkdtempSync(join(tmpdir(), 'strzemie-'));
  magazyn = otworzMagazyn(baza());
  api = utworzApi(magazyn);
});
afterEach(() => {
  magazyn.zamknij();
  rmSync(katalog, { recursive: true });
});

const pobierz = (sciezka: string) => api.request(`http://localhost${sciezka}`);
const zlec = async (tresc: unknown) => api.request('http://localhost/zestawy', {
  method: 'POST', body: JSON.stringify(tresc), headers: { 'content-type': 'application/json' },
});
const ZLECENIE = { liczba: 25, ziarno: 11, zakres: 'podstawowy' };

describe('zestawy przykładów', () => {
  it('losuje, zapisuje i oddaje te same belki w trzech formatach, także po ponownym otwarciu bazy', async () => {
    const odpowiedz = await zlec(ZLECENIE);
    expect(odpowiedz.status).toBe(201);
    const wpis = await odpowiedz.json() as WpisZestawu;
    expect(wpis).toMatchObject(ZLECENIE);
    magazyn.zamknij();
    magazyn = otworzMagazyn(baza());
    api = utworzApi(magazyn);

    expect(await (await pobierz('/zestawy')).json()).toEqual([wpis]);
    const json = await pobierz(`/zestawy/${wpis.id}/json`);
    expect(json.headers.get('content-disposition')).toBe('attachment; filename="belki-podstawowy-25-ziarno-11.json"');
    const zestaw = jsonNaZestaw(await json.text());
    expect(zestaw.rekordy).toHaveLength(25);
    expect(zestaw.ziarno).toBe(11);
    expect(csvNaRekordy(await (await pobierz(`/zestawy/${wpis.id}/csv`)).text())).toEqual(zestaw.rekordy);
    const excel = new Uint8Array(await (await pobierz(`/zestawy/${wpis.id}/csv-excel`)).arrayBuffer());
    expect(Array.from(excel.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  });

  it('nie liczy drugi raz tego samego zlecenia, nawet wysłanego dwa razy naraz', async () => {
    const [a, b] = await Promise.all([zlec(ZLECENIE), zlec(ZLECENIE)]);
    expect([a.status, b.status].toSorted((x, y) => x - y)).toEqual([200, 201]);
    expect(await a.json()).toEqual(await b.json());
    expect(magazyn.zestawy()).toHaveLength(1);
  });

  it('w trakcie losowania odpowiada na inne zapytania', { retry: 2 }, async () => {
    const losowanie = { gotowe: false };
    const duzy = zlec({ liczba: 1500, ziarno: 1, zakres: 'podstawowy' }).then((o) => { losowanie.gotowe = true; return o; });
    let najdluzej = 0;
    let zapytan = 0;
    while (!losowanie.gotowe) {
      const od = performance.now();
      expect((await pobierz('/projekty')).status).toBe(200);
      najdluzej = Math.max(najdluzej, performance.now() - od);
      zapytan++;
      await new Promise((r) => { setTimeout(r, 5); });
    }
    expect((await duzy).status).toBe(201);
    expect(zapytan).toBeGreaterThan(20);
    expect(najdluzej).toBeLessThan(limitCzasu(250));
  });

  it.each([
    [{ ...ZLECENIE, liczba: 3001 }, 'liczba'], [{ ...ZLECENIE, liczba: 0 }, 'liczba'], [{ ...ZLECENIE, liczba: 2.5 }, 'liczba'],
    [{ ...ZLECENIE, ziarno: -1 }, 'ziarno'], [{ ...ZLECENIE, zakres: 'dowolny' }, 'zakres'],
  ])('odrzuca %o i wskazuje pole', async (tresc, pole) => {
    const o = await zlec(tresc);
    expect(o.status).toBe(400);
    expect(await o.json()).toMatchObject({ blad: 'Dane zestawu są niepoprawne.', pola: [{ sciezka: pole }] });
    expect(magazyn.zestawy()).toEqual([]);
  });

  it('odpowiada 404 na nieznany zestaw i format', async () => {
    const { id } = await (await zlec(ZLECENIE)).json() as WpisZestawu;
    expect((await pobierz(`/zestawy/${id}/xlsx`)).status).toBe(404);
    expect((await pobierz('/zestawy/nie-ma/json')).status).toBe(404);
  });

  it('dokłada tabelę do bazy z poprzedniej wersji programu i zostawia w niej projekty', () => {
    const { id } = magazyn.dodaj(nowyProjekt());
    magazyn.zamknij();
    const db = new DatabaseSync(baza());
    db.exec('drop table zestawy; pragma user_version = 1;');
    db.close();
    magazyn = otworzMagazyn(baza());
    expect(magazyn.zestawy()).toEqual([]);
    expect(magazyn.odczytaj(id)?.projekt).toEqual(nowyProjekt());
  });
});
