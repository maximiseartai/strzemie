import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { Client as KlientV2, StreamableHTTPClientTransport as HttpV2 } from '@modelcontextprotocol/client';
import { StdioClientTransport as StdioV2 } from '@modelcontextprotocol/client/stdio';
import { Client as KlientV1 } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport as StdioV1 } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport as HttpV1 } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { zJson, type Json, type PolaJson } from '@strzemie/edycja/json';
import { oknoWPamieci, type OknoWPamieci } from '@strzemie/narzedzia';
import { Hono } from 'hono';
import { odczytajWynik, odKlienta, type Nazwa } from '../../../pakiety/narzedzia/testy/wyniki.ts';
import { utworzAgenta } from '../src/agent/index.ts';
import { sciezkaPlikuAgenta, type PlikAgenta } from '../src/agent/plik.ts';
import { WERSJA_PROGRAMU } from '../src/wersja.ts';

export const STDIO = join(mkdtempSync(join(tmpdir(), 'strzemie-stdio-')), 'agent.mjs');

const SERWER = resolve(import.meta.dirname, '..');

const VITE = resolve(SERWER, '../../node_modules/vite/bin/vite.js');

export function zbudujStdio(): () => void {
  execFileSync(process.execPath, [VITE, 'build', '--logLevel', 'error', '--bypass-lock', '--outDir', dirname(STDIO)], { cwd: SERWER });

  return () => rmSync(dirname(STDIO), { recursive: true, force: true });
}

export interface Program {
  adres: string;
  katalog: string;
  plik(): PlikAgenta;
  strona<T>(sciezka: string, tresc?: Json): Promise<T>;
  zamknij(): Promise<void>;
  padnij(): Promise<void>;
}

export async function program(wersja = WERSJA_PROGRAMU, katalog = mkdtempSync(join(tmpdir(), 'strzemie-agent-')), strona?: string, naPorcie = 0): Promise<Program> {
  const agent = utworzAgenta({ katalogDanych: katalog, polecenie: [process.execPath, STDIO, katalog], wersja, ...(strona !== undefined && { strona }) });
  const app = new Hono().route('/', agent.dlaAgenta).route('/api/agent', agent.dlaStrony);
  const serwer = serve({ fetch: app.fetch, port: naPorcie, hostname: '127.0.0.1' });
  await new Promise<void>((ok) => { serwer.once('listening', ok); });
  const { port } = serwer.address() as AddressInfo;
  const adres = `http://127.0.0.1:${port}`;
  agent.dziala(port);

  return {
    adres, katalog,
    plik: () => JSON.parse(readFileSync(sciezkaPlikuAgenta(katalog), 'utf8')) as PlikAgenta,
    strona: async <T>(sciezka: string, tresc?: Json) => (await (await fetch(`${adres}/api/agent${sciezka === '/' ? '' : sciezka}`, tresc === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tresc) })).json()) as T,
    zamknij: async () => {
      agent.zamknij();
      await new Promise((ok) => { serwer.close(ok); });
    },
    padnij: () => new Promise<void>((ok) => {
      serwer.close(() => ok());

      if ('closeAllConnections' in serwer) serwer.closeAllConnections();
    }),
  };
}

export async function wlaczony(): Promise<Program> {
  const p = await program();
  await p.strona('/', { wlaczony: true });

  return p;
}

export const posprzataj = (p: Program): void => rmSync(p.katalog, { recursive: true, force: true });

export async function udawaneOkno(p: Program, id: { nazwa: string } = { nazwa: 'Belka' }): Promise<{ okno: OknoWPamieci; zamknij(): void }> {
  const wpis = await p.strona<{ id: string; klucz: string }>('/okna', id);
  const okno = oknoWPamieci(undefined, wpis.id, false);
  const koniec = new AbortController();
  const strumien = await fetch(`${p.adres}/api/agent/okna/${wpis.klucz}/zdarzenia`, { signal: koniec.signal });
  void (async () => {
    let reszta = '';

    for await (const kawalek of strumien.body!.pipeThrough(new TextDecoderStream())) {
      const czesci = (reszta + kawalek).split('\n\n');
      reszta = czesci.pop()!;

      for (const c of czesci) {
        const z = JSON.parse(c.replace(/^data: /, '')) as { co: string; zlecenie: { nr: number; kto: string; polecenie: Parameters<OknoWPamieci['wykonaj']>[0] } };

        if (z.co !== 'polecenie') return;
        const { nr, kto, polecenie } = z.zlecenie;
        await p.strona(`/okna/${wpis.klucz}/odpowiedzi/${nr}`, await okno.wykonaj(polecenie, { kto, przerwij: koniec.signal }));
      }
    }
  })().catch(() => undefined);

  return { okno, zamknij: () => koniec.abort() };
}

const JA = { name: 'claude-code', version: '1.0.0' };

const stdio = (p: Program) => ({ command: process.execPath, args: [STDIO, p.katalog], stderr: 'ignore' as const });

const naglowki = (p: Program) => ({ requestInit: { headers: { Authorization: `Bearer ${p.plik().token}` } } });

const adresMcp = (p: Program) => new URL(`${p.adres}/mcp`);

export const KLIENCI = {
  'pakiet 2.6 na nowym protokole': {
    HTTP: async (p: Program) => {
      const k = new KlientV2(JA, { versionNegotiation: { mode: 'auto' } });
      await k.connect(new HttpV2(adresMcp(p), naglowki(p)));

      return k;
    },
    stdio: async (p: Program, env: Readonly<Record<string, string>> = {}) => {
      const k = new KlientV2(JA, { versionNegotiation: { mode: 'auto' } });
      await k.connect(new StdioV2({ ...stdio(p), env: { ...env } }));

      return k;
    },
  },
  'pakiet 2.6 na starym protokole': {
    HTTP: async (p: Program) => {
      const k = new KlientV2(JA);
      await k.connect(new HttpV2(adresMcp(p), naglowki(p)));

      return k;
    },
    stdio: async (p: Program) => {
      const k = new KlientV2(JA);
      await k.connect(new StdioV2(stdio(p)));

      return k;
    },
  },
  'stary pakiet 1.32': {
    HTTP: async (p: Program) => {
      const k = new KlientV1(JA);
      await k.connect(new HttpV1(adresMcp(p), naglowki(p)));

      return k;
    },
    stdio: async (p: Program) => {
      const k = new KlientV1(JA);
      await k.connect(new StdioV1(stdio(p)));

      return k;
    },
  },
};

interface Klient {
  callTool(p: { name: string; arguments?: PolaJson }): Promise<object>;
  close(): Promise<void>;
}

export async function wolaj<N extends Nazwa>(k: Klient, name: N, args: PolaJson = {}) {
  const { isError, content, structuredContent } = odKlienta(zJson.parse(await k.callTool({ name, arguments: args })));

  return { blad: isError, tekst: content[0]?.text ?? '', get dane() { return odczytajWynik(name, structuredContent); } };
}
