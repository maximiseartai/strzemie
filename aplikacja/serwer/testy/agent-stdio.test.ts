import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { KLIENCI, posprzataj, program, STDIO, udawaneOkno, wlaczony, wolaj, zbudujStdio } from './agent-pomoc.ts';

beforeAll(zbudujStdio);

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
    expect(bezOkna.dane.wersja).toBe(po.dane.wersja);
    expect(bezOkna.dane.gdzie).toMatch(/nikt go nie otworzył.*http:/);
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

    for (const { blad, tekst } of odpowiedzi) {
      expect(blad).toBe(true);
      expect(tekst).toMatch(/Nic nie policzono.*zacznij nowy dokument/);
    }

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
      stan: () => wolaj(k, 'stan', { okno: wersja.replace(/\..*$/u, '') }),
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

it('proces stdio wstaje szybko', () => {
  const start = performance.now();
  expect(spawnSync(process.execPath, [STDIO], { stdio: 'ignore', timeout: 5000 }).status).toBe(2);
  expect(performance.now() - start).toBeLessThan(1500);
});
