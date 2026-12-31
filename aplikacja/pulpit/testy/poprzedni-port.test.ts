import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { odczytajPlik, ostatniPort, sciezkaPlikuAgenta } from '../../serwer/src/agent/plik.ts';
import { otworzMagazyn } from '../../serwer/src/baza.ts';
import type { Serwer } from '../../serwer/src/serwer.ts';
import { uruchomNaPoprzednimPorcie } from '../src/poprzedni-port.ts';

let katalog: string;

beforeEach(() => { katalog = mkdtempSync(join(tmpdir(), 'strzemie-port-')); });

afterEach(() => rmSync(katalog, { recursive: true, force: true }));

const start = (port = 0): Promise<Serwer> => uruchomNaPoprzednimPorcie(otworzMagazyn(':memory:'), { port, token: 'sesja', agent: { katalogDanych: katalog, polecenie: null, wersja: 'x' } });

const wlacz = async ({ port }: Serwer): Promise<void> => {
  expect((await fetch(`http://127.0.0.1:${port}/api/agent`, { method: 'POST', headers: { authorization: 'Bearer sesja', 'content-type': 'application/json' }, body: '{"wlaczony":true}' })).status).toBe(200);
};

const token = (): string | undefined => odczytajPlik(sciezkaPlikuAgenta(katalog))?.token;

it('program z włączonym agentem wraca na ten sam port z tym samym tokenem, trzy razy pod rząd', async () => {
  const pierwszy = await start();
  await wlacz(pierwszy);
  const zapisany = token();
  await pierwszy.zamknij();

  for (let i = 0; i < 3; i++) {
    const nastepny = await start();
    expect([nastepny.port, token()]).toEqual([pierwszy.port, zapisany]);
    await nastepny.zamknij();
  }
});

it('gdy ktoś zajął poprzedni port, program wstaje na innym i z nowym tokenem', async () => {
  const pierwszy = await start();
  await wlacz(pierwszy);
  const zapisany = token();
  await pierwszy.zamknij();
  const obcy = createServer();
  await new Promise<void>((ok) => { obcy.listen(pierwszy.port, '127.0.0.1', ok); });
  const drugi = await start();
  expect(drugi.port).not.toBe(pierwszy.port);
  expect(token()).not.toBe(zapisany);
  expect(ostatniPort(katalog)).toBe(drugi.port);
  await drugi.zamknij();
  obcy.close();
});

it('wyłączony agent niczego nie zapamiętuje, a port podany wprost ma pierwszeństwo', async () => {
  const bez = await start();
  await bez.zamknij();
  expect(ostatniPort(katalog)).toBeNull();
  const wolny = await start();
  await wlacz(wolny);
  await wolny.zamknij();
  const zajmuje = await start();
  await expect(start(zajmuje.port)).rejects.toThrow('EADDRINUSE');
  await zajmuje.zamknij();
});
