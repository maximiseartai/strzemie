import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { Agent, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as poczekaj } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nowyProjekt } from '@strzemie/silnik';
import { otworzMagazyn, type Magazyn } from '../src/baza.ts';
import { uruchomSerwer, type Serwer } from '../src/serwer.ts';

let katalog: string;
let magazyn: Magazyn;
let serwer: Serwer | null = null;
beforeEach(() => {
  katalog = mkdtempSync(join(tmpdir(), 'strzemie-'));
  magazyn = otworzMagazyn(join(katalog, 'nasza.db'));
});
afterEach(async () => {
  await serwer?.zamknij();
  serwer = null;
  magazyn.zamknij();
  rmSync(katalog, { recursive: true });
});

const projekt = (nazwa: string) => ({ ...nowyProjekt(), nazwa });
const zapytaj = (sciezka: string, naglowki: Record<string, string> = {}) => fetch(`http://127.0.0.1:${serwer!.port}${sciezka}`, { headers: naglowki });

describe('serwer z tokenem', () => {
  it('odpowiada tylko temu, kto poda token', async () => {
    serwer = await uruchomSerwer(magazyn, { port: 0, token: 'dobry' });
    expect((await zapytaj('/api/projekty')).status).toBe(401);
    expect((await zapytaj('/api/projekty', { authorization: 'Bearer zly' })).status).toBe(401);
    expect((await zapytaj('/', { authorization: '' })).status).toBe(401);
    expect(await (await zapytaj('/api/projekty', { authorization: 'Bearer dobry' })).json()).toEqual([]);
  });

  it('bez tokenu działa tak jak po npm start', async () => {
    serwer = await uruchomSerwer(magazyn, { port: 0 });
    expect(await (await zapytaj('/api/zdrowie')).json()).toEqual({ ok: true });
  });

  it('zajęty port to odrzucona obietnica, a nie serwer, którego nie ma', async () => {
    serwer = await uruchomSerwer(magazyn, { port: 0 });
    await expect(uruchomSerwer(magazyn, { port: serwer.port })).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });
});

describe('projekty z innej bazy', () => {
  it('kopiuje brakujące, nie rusza zmienionych tutaj ani tamtej bazy', () => {
    const sciezka = join(katalog, 'dawna.db');
    const dawna = otworzMagazyn(sciezka);
    const [a, b, usuniety] = ['A', 'B', 'Usunięty'].map((n) => dawna.dodaj(projekt(n)));
    dawna.usun(usuniety!.id);

    // Dawna baza jest cały czas otwarta, tak jak przy działającym `npm start`.
    expect(magazyn.ileNowych(sciezka)).toBe(2);
    expect(magazyn.przenies(sciezka)).toBe(2);
    expect(magazyn.odczytaj(a!.id)).toEqual(dawna.odczytaj(a!.id));

    magazyn.zapisz(b!.id, 1, projekt('B po zmianie'));
    dawna.dodaj(projekt('C'));
    expect(magazyn.przenies(sciezka)).toBe(1);
    expect(magazyn.lista().map((w) => w.nazwa).sort()).toEqual(['A', 'B po zmianie', 'C']);
    expect(dawna.lista().map((w) => w.nazwa).sort()).toEqual(['A', 'B', 'C']);
    dawna.zamknij();
  });

  it('mówi, dlaczego pliku nie da się użyć', () => {
    const [obca, nowsza, smiec] = ['obca.db', 'nowsza.db', 'smiec.db'].map((n) => join(katalog, n)) as [string, string, string];
    new DatabaseSync(obca).exec('create table inne (a)');
    new DatabaseSync(nowsza).exec('pragma user_version = 999');
    writeFileSync(smiec, 'to nie jest baza, tylko zwykły tekst, dłuższy niż nagłówek pliku SQLite, który ma sto bajtów i zaczyna się inaczej');
    expect(() => magazyn.ileNowych(obca)).toThrow('W tym pliku nie ma projektów Strzemienia.');
    expect(() => magazyn.ileNowych(nowsza)).toThrow('Ta baza pochodzi z nowszej wersji Strzemienia.');
    expect(() => magazyn.ileNowych(smiec)).toThrow(/not a database/);
  });
});

it('zapytanie, które trwa w chwili zamykania, dostaje odpowiedź i nie wstrzymuje potem serwera', async () => {
  const zamykany = await uruchomSerwer(magazyn, { port: 0 });
  const polaczenia = new Agent({ keepAlive: true });
  const zapytanie = request({ host: '127.0.0.1', port: zamykany.port, path: '/api/projekty', method: 'POST', agent: polaczenia, headers: { 'content-type': 'application/json' } });

  const kod = new Promise<number | undefined>((ok) => {
    zapytanie.once('response', (o) => {
      o.resume();
      ok(o.statusCode);
    });
  });

  zapytanie.write('{"projekt":');
  await poczekaj(50);
  const start = performance.now();
  const koniec = zamykany.zamknij();
  zapytanie.end('null}');
  expect(await kod).toBe(400);
  await koniec;
  expect(performance.now() - start).toBeLessThan(1500);
  polaczenia.destroy();
});
