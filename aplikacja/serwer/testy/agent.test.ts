import { existsSync, statSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { Client as KlientV1 } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport as HttpV1 } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { INSTRUKCJA, NARZEDZIA } from '@strzemie/narzedzia';
import { analizuj, projektStartowy, type Projekt } from '@strzemie/silnik';
import { PULS_CO_MS } from '../src/agent/index.ts';
import { ostatniPort, sciezkaPlikuAgenta } from '../src/agent/plik.ts';
import { otworzMagazyn } from '../src/baza.ts';
import { uruchomSerwer } from '../src/serwer.ts';
import { WERSJA_PROGRAMU } from '../src/wersja.ts';
import { KLIENCI, posprzataj, program, STDIO, udawaneOkno, wolaj, type Program } from './agent-pomoc.ts';

const BUDZET_LISTY = 12_500;

beforeAll(() => { execFileSync(process.execPath, [resolve(import.meta.dirname, '../../../node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error'], { cwd: resolve(import.meta.dirname, '..') }); });

const wlaczony = async (): Promise<Program> => {
  const p = await program();
  await p.strona('/', { wlaczony: true });

  return p;
};

describe.each(Object.entries(KLIENCI))('%s', (_nazwa, polacz) => {
  describe.each(['HTTP', 'stdio'] as const)('po %s', (droga) => {
    let p: Program;
    beforeAll(async () => { p = await wlaczony(); });
    afterAll(async () => {
      await p.zamknij();
      posprzataj(p);
    });

    it('zmienia i cofa to, co jest w oknie, a liczby są z silnika', async () => {
      const { okno } = await udawaneOkno(p);
      const k = await polacz[droga](p);
      const { tools } = await k.listTools();
      expect(tools.map((t) => t.name)).toEqual(NARZEDZIA.map((n) => n.nazwa));
      expect(tools.every((t) => t.outputSchema && t.annotations?.openWorldHint === false && t.annotations.destructiveHint === false)).toBe(true);
      expect(tools.reduce((s, t) => s + (t.description?.length ?? 0) + JSON.stringify(t.inputSchema).length, 0)).toBeLessThanOrEqual(BUDZET_LISTY);
      expect(k.getInstructions()).toBe(INSTRUKCJA);
      const stan = await wolaj(k, 'stan');
      const po = await wolaj(k, 'zmien', { wersja: stan.dane.wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 450 }] });
      expect(po.blad, po.tekst).toBe(false);
      expect(JSON.parse(po.tekst)).toEqual(po.dane);
      expect(okno.tresc()).toMatchObject({ przekroj: { h: 450 }, agent: [{ kto: 'Claude Code' }] });
      const wprost = analizuj(okno.tresc() as Projekt);
      const { dane } = await wolaj(k, 'policz', { pytanie: { o: 'kroki', zrodlo: 'zginanie' } });
      expect(wprost.ok && dane.kroki?.length).toBeGreaterThan(3);
      const cofniete = await wolaj(k, 'zmien', { wersja: po.dane.wersja, dzialania: [{ co: 'cofnij' }] });
      expect(cofniete.dane.po).toEqual(stan.dane.werdykt);
      expect(okno.tresc()).toEqual(projektStartowy());
      expect((await p.strona<{ polaczenie: unknown }>('/')).polaczenie).toMatchObject({ kto: 'Claude Code', droga });
      await k.close();
    });
  });
});

const zAdres = z.object({ port: z.number() });

async function podsluchujacePosrednictwo() {
  const uslyszalo: string[] = [];

  const posrednik = createServer((q, r) => {
    uslyszalo.push(`${q.url} ${JSON.stringify(q.headers)}`);
    r.writeHead(502).end();
  });

  posrednik.on('connect', (q, gniazdo) => {
    uslyszalo.push(`CONNECT ${q.url}`);
    gniazdo.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
  });
  await new Promise<void>((ok) => { posrednik.listen(0, '127.0.0.1', ok); });
  const { port } = zAdres.parse(posrednik.address());

  return { uslyszalo, adres: `http://127.0.0.1:${port}`, zamknij: () => posrednik.close() };
}

describe('stdio w środowisku z proxy, jak w firmie i na uczelni', () => {
  it.each([{ NODE_USE_ENV_PROXY: '1' }, { NODE_USE_ENV_PROXY: '1', NO_PROXY: 'uczelnia.example', no_proxy: 'uczelnia.example' }])('%o: token i belka nie idą przez proxy, a agent widzi okno', async (ustawienia) => {
    const p = await wlaczony();
    await udawaneOkno(p);
    const proxy = await podsluchujacePosrednictwo();
    const k = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p, { ...ustawienia, HTTP_PROXY: proxy.adres, http_proxy: proxy.adres, HTTPS_PROXY: proxy.adres });
    const stan = await wolaj(k, 'stan');
    expect(stan.dane.gdzie).toBe('w oknie Strzemienia');
    expect(proxy.uslyszalo).toEqual([]);
    await k.close();
    proxy.zamknij();
    await p.zamknij();
    posprzataj(p);
  });
});

it('klient MCP słyszy po polsku, co poprawić w zapytaniu', async () => {
  const p = await wlaczony();
  await udawaneOkno(p);
  const k = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p);
  const { blad, tekst } = await wolaj(k, 'policz', { pytanie: { o: 'sila' } });
  expect(blad).toBe(true);
  expect(tekst).toMatch(/pytanie\.o: ma tu być jedno z: warunki, /);
  await k.close();
  await p.zamknij();
  posprzataj(p);
});

describe('stdio bez okna', () => {
  it('liczy w pamięci i mówi to, a po starcie programu przenosi projekt do okna i niczego nie gubi', async () => {
    const p = await wlaczony();
    await p.zamknij();
    expect(p.plik().adres).toBeNull();
    const k = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p);
    const stan = await wolaj(k, 'stan');
    expect(stan.dane.gdzie).toMatch(/nie jest uruchomione.*belka startowa programu, a nie praca użytkownika/);
    const nowy = await wolaj(k, 'dokument', { wersja: stan.dane.wersja, zrob: { co: 'nowy', rodzaj: 'belka', nazwa: 'Od agenta' } });
    const po = await wolaj(k, 'zmien', { wersja: nowy.dane.wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 610 }] });
    expect(po.blad).toBe(false);
    expect((await wolaj(k, 'oddaj', { format: 'link' })).dane.link).toMatch(/^http:\/\/localhost:4310\/#belka=/);
    expect((await wolaj(k, 'ekran', { wersja: po.dane.wersja, widok: 'wykresy' })).tekst).toMatch(/żadne nie jest otwarte/);

    const drugi = await program(undefined, p.katalog);
    const bezOkna = await wolaj(k, 'stan');
    expect(bezOkna.dane).toMatchObject({ wersja: po.dane.wersja, gdzie: expect.stringMatching(/nikt go nie otworzył.*http:/) });
    expect((await wolaj(k, 'oddaj', { format: 'link' })).dane.link).toMatch(new RegExp(`^http://localhost:${new URL(drugi.adres).port}/#belka=`));
    const { okno, zamknij } = await udawaneOkno(drugi);
    const dalej = await wolaj(k, 'zmien', { wersja: po.dane.wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.b', wartosc: 400 }] });
    expect(dalej.tekst).toMatch(/projekt jest teraz otwarty w jego oknie/);
    expect(okno.tresc()).toMatchObject({ przekroj: { h: 610 } });
    const wOknie = await wolaj(k, 'stan');
    expect(wOknie.dane.gdzie).toBe('w oknie Strzemienia');
    zamknij();
    await expect.poll(async () => (await wolaj(k, 'stan')).tekst).toMatch(/żadne jego okno nie jest otwarte.*http/);
    await k.close();
    await drugi.zamknij();
    posprzataj(drugi);
  });
  it('nowy proces przy zamkniętym programie nie liczy belki startowej, choćby dostał wersję z poprzedniego', async () => {
    const p = await wlaczony();
    await udawaneOkno(p);
    const pierwszy = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p);
    const { dane: { wersja: zOkna } } = await wolaj(pierwszy, 'stan');
    await pierwszy.close();
    await p.zamknij();
    const k = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p);
    const { dane: { wersja: zPamieci } } = await wolaj(k, 'stan');

    const odpowiedzi = [
      await wolaj(k, 'policz', { pytanie: { o: 'sily' } }), await wolaj(k, 'policz', { wersja: zPamieci, pytanie: { o: 'sily' } }), await wolaj(k, 'oddaj', { format: 'json' }), await wolaj(k, 'oddaj', { format: 'link' }),
      await wolaj(k, 'dobierz', { czego: 'zbrojenie' }), await wolaj(k, 'zmien', { wersja: zPamieci, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 700 }] }),
    ];

    for (const o of odpowiedzi) expect(o).toMatchObject({ blad: true, tekst: expect.stringMatching(/Nic nie policzono.*zacznij nowy dokument/) });
    expect(await wolaj(k, 'policz', { wersja: zOkna, pytanie: { o: 'sily' } })).toMatchObject({ blad: true });
    const nowy = await wolaj(k, 'dokument', { wersja: zPamieci, zrob: { co: 'nowy', rodzaj: 'belka', nazwa: 'Od agenta' } });
    expect((await wolaj(k, 'policz', { wersja: nowy.dane.wersja, pytanie: { o: 'sily' } })).blad).toBe(false);
    await k.close();
    posprzataj(p);
  });
  it.each(['stan', 'policz', 'oddaj', 'dobierz', 'zmien', 'bez wersji'] as const)('po zamknięciu programu %s odmawia, zamiast liczyć belkę startową', async (co) => {
    const p = await wlaczony();
    await udawaneOkno(p);
    const k = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p);
    const stan = await wolaj(k, 'stan');
    const { dane: { wersja } } = await wolaj(k, 'dokument', { wersja: stan.dane.wersja, zrob: { co: 'nowy', rodzaj: 'belka', wymiary: { dlugosc: 9 }, nazwa: 'Podciąg 9 m' } });
    await p.zamknij();

    const po = await {
      stan: () => wolaj(k, 'stan', { okno: wersja.split('.')[0]! }),
      policz: () => wolaj(k, 'policz', { wersja, pytanie: { o: 'sily' } }),
      oddaj: () => wolaj(k, 'oddaj', { wersja, format: 'json' }),
      dobierz: () => wolaj(k, 'dobierz', { wersja, czego: 'zbrojenie' }),
      zmien: () => wolaj(k, 'zmien', { wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 700 }] }),
      'bez wersji': () => wolaj(k, 'stan'),
    }[co]();

    expect(po.tekst).toMatch(/Strzemię zostało zamknięte.*Nic nie policzono/);
    expect(po.blad).toBe(true);
    await k.close();
    posprzataj(p);
  });
  it('wyłączony agent i inna wersja programu kończą się zdaniem, a nie liczeniem', async () => {
    const p = await program();
    const k = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p);
    expect((await wolaj(k, 'stan')).tekst).toMatch(/Agent jest wyłączony/);
    await p.zamknij();
    const inny = await program('9.9.9', p.katalog);
    await inny.strona('/', { wlaczony: true });
    await udawaneOkno(inny);
    expect((await wolaj(k, 'stan')).tekst).toMatch(/wersję 9\.9\.9.*uruchomił agenta jeszcze raz/);
    await k.close();
    await inny.zamknij();
    posprzataj(inny);
  });
});

describe('dwa programy na starym protokole naraz', () => {
  it('każdy ma w śladzie swoje imię, choć przedstawił się tylko raz', async () => {
    const p = await wlaczony();
    const { okno } = await udawaneOkno(p);

    const polacz = async (name: string) => {
      const k = new KlientV1({ name, version: '1' });
      await k.connect(new HttpV1(new URL(`${p.adres}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${p.plik().token}` } } }));

      return k;
    };

    const [codex, cursor] = [await polacz('codex-mcp-client'), await polacz('cursor')];

    for (const [k, h] of [[codex, 510], [cursor, 520], [codex, 530]] as const) {
      const { dane: { wersja } } = await wolaj(k, 'stan');
      expect((await wolaj(k, 'zmien', { wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: h }] })).blad).toBe(false);
    }

    expect(okno.tresc().agent?.map((wpis) => wpis.kto)).toEqual(['Codex', 'Cursor', 'Codex']);
    await Promise.all([codex.close(), cursor.close()]);
    await p.zamknij();
    posprzataj(p);
  });
});

it('token nie trafia do obcego programu, który zajął ten sam port na [::1]', async () => {
  const p = await wlaczony();
  await p.zamknij();
  const serwer = await uruchomSerwer(otworzMagazyn(':memory:'), { port: 0, agent: { katalogDanych: p.katalog, polecenie: ['x'], wersja: WERSJA_PROGRAMU } });
  const przejete: string[] = [];

  const obcy = createServer((q, r) => {
    przejete.push(q.headers.authorization ?? 'bez tokenu');
    r.end();
  });

  await new Promise<void>((ok) => { obcy.listen(serwer.port, '::1', ok); });
  const k = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p);
  expect((await wolaj(k, 'stan')).dane.gdzie).toMatch(/^bez okna: Strzemię działa pod adresem http:\/\/localhost:\d+\S*, ale nikt go nie otworzył/);
  expect(przejete).toEqual([]);
  expect((await (await fetch(`http://127.0.0.1:${serwer.port}/api/agent`)).json())).toMatchObject({ adres: `http://127.0.0.1:${serwer.port}/mcp` });
  await k.close();
  obcy.close();
  await serwer.zamknij();
  posprzataj(p);
});

describe('włącznik i token', () => {
  it('wyłączony nie ma adresów ani pliku, a wyłączenie i nowy token działają od razu', async () => {
    const p = await program();
    const sciezka = sciezkaPlikuAgenta(p.katalog);
    const zToken = async (token: string, adres = '/okno') => (await fetch(`${p.adres}${adres}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: '{"kto":"x","polecenie":null}' })).status;
    expect(existsSync(sciezka)).toBe(false);
    expect([await zToken('x'.repeat(43)), await zToken('x'.repeat(43), '/mcp')]).toEqual([404, 404]);
    await p.strona('/', { wlaczony: true });
    const stary = p.plik().token;

    if (process.platform !== 'win32') expect(statSync(sciezka).mode & 0o777).toBe(0o600);
    expect(JSON.stringify(await p.strona('/'))).not.toContain(stary);
    expect(await zToken(stary)).toBe(200);
    await p.strona('/token', {});
    expect([await zToken(stary), await zToken(p.plik().token)]).toEqual([401, 200]);
    const nowy = p.plik().token;
    await p.strona('/', { wlaczony: false });
    expect([existsSync(sciezka), await zToken(nowy), await zToken(nowy, '/mcp')]).toEqual([false, 404, 404]);
    await p.zamknij();
    posprzataj(p);
  });
  it('po ponownym uruchomieniu na tym samym porcie token jest ten sam', async () => {
    const p = await wlaczony();
    const { token } = p.plik();
    await p.zamknij();
    const drugi = await program(undefined, p.katalog, undefined, Number(new URL(p.adres).port));
    expect(drugi.plik()).toMatchObject({ token, adres: p.adres });
    await drugi.zamknij();
    posprzataj(drugi);
  });
});

describe('aplikacja na komputer', () => {
  it('link prowadzi do programu, także gdy jest zamknięty, a port z ostatniego razu zostaje zapisany', async () => {
    const p = await program(undefined, undefined, 'strzemie://app');
    await p.strona('/', { wlaczony: true });
    const { okno } = await udawaneOkno(p);
    const k = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p);
    expect((await wolaj(k, 'oddaj', { format: 'link' })).dane.link).toMatch(/^strzemie:\/\/app\/#belka=/);
    expect(okno.tresc()).toEqual(projektStartowy());
    await k.close();
    const port = Number(new URL(p.adres).port);
    await p.zamknij();
    expect(p.plik()).toMatchObject({ adres: null, port });
    expect(ostatniPort(p.katalog)).toBe(port);
    const poZamknieciu = await KLIENCI['pakiet 2.6 na nowym protokole'].stdio(p);
    const { dane: { wersja } } = await wolaj(poZamknieciu, 'stan');
    const nowy = await wolaj(poZamknieciu, 'dokument', { wersja, zrob: { co: 'nowy', rodzaj: 'belka' } });
    const { dane } = await wolaj(poZamknieciu, 'oddaj', { wersja: nowy.dane.wersja, format: 'link' });
    expect(dane.link).toMatch(/^strzemie:\/\/app\/#belka=/);
    expect(dane.uwagi.join(' ')).not.toContain('npm start');
    await poZamknieciu.close();
    posprzataj(p);
  });
  it('co minutę coś idzie do okna, bo pośrednik zrywa połączenie, w którym długo nic się nie dzieje', async () => {
    const p = await wlaczony();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

    try {
      const { klucz } = await p.strona<{ klucz: string }>('/okna', { nazwa: 'Belka' });
      const koniec = new AbortController();
      const czytnik = (await fetch(`${p.adres}/api/agent/okna/${klucz}/zdarzenia`, { signal: koniec.signal })).body!.pipeThrough(new TextDecoderStream()).getReader();
      vi.advanceTimersByTime(PULS_CO_MS);
      expect((await czytnik.read()).value).toBe(':\n\n');
      koniec.abort();
    } finally {
      vi.useRealTimers();
    }

    await p.zamknij();
    posprzataj(p);
  });
});

describe('ataki', () => {
  let p: Program;
  beforeAll(async () => {
    p = await wlaczony();
    await udawaneOkno(p);
  });
  afterAll(async () => {
    await p.zamknij();
    posprzataj(p);
  });
  const LISTA = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } });

  const wyslij = (zmiany: Record<string, string | undefined> = {}, tresc = LISTA, sciezka = '/mcp', method = 'POST') => {
    const h = new Headers({ 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${p.plik().token}`, 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/list' });

    for (const [n, w] of Object.entries(zmiany)) if (w === undefined) h.delete(n); else h.set(n, w);

    return fetch(`${p.adres}${sciezka}`, { method, headers: h, ...(method === 'POST' && { body: tresc }) });
  };

  it.each(['https://zla-strona.example', 'http://localhost:3000', 'null'])('Origin %s odpada na obu adresach, także bez tokenu', async (Origin) => {
    for (const sciezka of ['/mcp', '/okno']) expect((await wyslij({ Origin, Authorization: undefined }, LISTA, sciezka)).status).toBe(403);
  });
  it('nasz własny adres jako Origin też odpada', async () => expect((await wyslij({ Origin: p.adres })).status).toBe(403));
  it.each([undefined, 'Bearer zly-token-0123456789-0123456789', 'Basic abc'])('token %s odpada', async (Authorization) => {
    for (const sciezka of ['/mcp', '/okno']) {
      const o = await wyslij({ Authorization }, LISTA, sciezka);
      expect([o.status, o.headers.get('www-authenticate')]).toEqual([401, 'Bearer']);
    }
  });
  it('nagłówek niezgodny z treścią 400, a stara sesja 405', async () => {
    const o = await wyslij({ 'Mcp-Method': 'tools/call' });
    expect([o.status, ((await o.json()) as { error: { code: number } }).error.code]).toEqual([400, -32020]);
    expect((await wyslij({}, '', '/mcp', 'GET')).status).toBe(405);
  });
  it.each([['/mcp', 20], ['/mcp', 40], ['/okno', 40]] as const)('na %s treść %i MB dostaje odmowę, a nie wisi', async (sciezka, MB) => {
    expect((await wyslij({}, ' '.repeat(MB * 1024 * 1024), sciezka)).status).toBe(413);
  });
  it('odmowa za dużej treści zawsze dociera, bo serwer najpierw doczytuje resztę', async () => {
    for (let i = 0; i < 40; i++) expect((await wyslij({}, ' '.repeat(3 * 1024 * 1024), i % 2 ? '/mcp' : '/okno')).status).toBe(413);
  });
  it('obca strona nie zgłosi okna, nie włączy agenta i nie wymieni tokenu', async () => {
    for (const naglowek of [{ Origin: 'https://zla-strona.example' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }]) {
      for (const [sciezka, tresc] of [['/okna', '{"nazwa":"x"}'], ['', '{"wlaczony":false}'], ['/token', '{}']] as const) {
        expect((await fetch(`${p.adres}/api/agent${sciezka}`, { method: 'POST', headers: { 'content-type': 'application/json', ...naglowek }, body: tresc })).status).toBe(403);
      }

      expect((await fetch(`${p.adres}/api/agent`, { headers: naglowek })).status).toBe(403);
    }
  });
  it('dziennik nie zawiera tokenu ani treści dokumentu', async () => {
    const wiersze: string[] = [];
    const szpieg = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { wiersze.push(a.map(String).join(' ')); });
    await wyslij({}, '{"zepsuty');
    await wyslij({}, JSON.stringify({ kto: 'x', polecenie: { co: 'zapisz', wersja: 'a.1', tresc: { nazwa: 'Tajna belka' }, opis: 'x' } }), '/okno');
    szpieg.mockRestore();
    expect(wiersze.join('\n')).not.toMatch(new RegExp(`Tajna belka|${p.plik().token}`));
  });
  it('po 120 wywołaniach w minucie jest 429', async () => {
    const statusy: number[] = [];

    for (let i = 0; i < 121; i++) statusy.push((await wyslij({}, '{"kto":"x","polecenie":null}', '/okno')).status);
    expect(statusy.at(-1)).toBe(429);
  });
});

it('proces stdio wstaje szybko', () => {
  const start = performance.now();
  expect(spawnSync(process.execPath, [STDIO], { stdio: 'ignore', timeout: 5000 }).status).toBe(2);
  expect(performance.now() - start).toBeLessThan(1500);
});
