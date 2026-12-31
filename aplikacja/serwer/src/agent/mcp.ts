import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Transform } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';
import { zJson, zPolaJson, type PolaJson } from '@strzemie/edycja/json';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { BladNarzedzia, INSTRUKCJA, LIMIT_TRESCI, NARZEDZIA, type Dostep, type WynikNarzedzia } from '@strzemie/narzedzia';
import { nic } from '@strzemie/narzedzia/zdanie';
import { jestPrzywitaniem, klientZWiadomosci, klientZWiersza, NIEZNANY_AGENT } from './klient.ts';
import { doDziennika } from '../dziennik.ts';

export interface Wykonawca {
  wykonaj(nazwa: string, argumenty: PolaJson, zlecajacy: { kto: string; przerwij: AbortSignal }): Promise<WynikNarzedzia>;
}

interface OpcjeMcp {
  wykonawca: Wykonawca;
  wersja: string;
  polaczono(kto: string): void;
}

const PAMIEC_LISTY = { ttlMs: 5 * 60 * 1000, cacheScope: 'private' } as const;

const NASZ_BLAD = nic`Strzemię nie wykonało polecenia z własnej winy. Szczegóły są w konsoli programu.`;

const ADNOTACJE: Record<Dostep, { readOnlyHint: boolean; idempotentHint: boolean }> = {
  odczyt: { readOnlyHint: true, idempotentHint: true }, zapis: { readOnlyHint: false, idempotentHint: false }, otwarcie: { readOnlyHint: false, idempotentHint: false }, widok: { readOnlyHint: false, idempotentHint: true },
};

const sladBezTresci = (e: Error): string => `${e.name}\n${e.stack?.split('\n').filter((w) => w.trimStart().startsWith('at ')).slice(0, 6).join('\n') ?? ''}`;

const dziennik = (co: string, cause: unknown): void => doDziennika(`[agent] ${co} ${cause instanceof Error ? sladBezTresci(cause) : 'nieznany błąd'}`);

function nowySerwer({ wykonawca, wersja }: OpcjeMcp, kto: () => string): McpServer {
  const serwer = new McpServer({ name: 'strzemie', title: 'Strzemię', version: wersja }, {
    instructions: INSTRUKCJA, cacheHints: { 'server/discover': PAMIEC_LISTY, 'tools/list': PAMIEC_LISTY }, logger: { warn: () => {} },
  });

  for (const n of NARZEDZIA) {
    serwer.registerTool(n.nazwa, { title: n.tytul, description: n.opis, inputSchema: n.wejscie, outputSchema: n.wynik, annotations: { ...ADNOTACJE[n.dostep], destructiveHint: false, openWorldHint: false } }, async (argumenty, ctx) => {
      try {
        const { wynik, zrzut } = await wykonawca.wykonaj(n.nazwa, zPolaJson.parse(argumenty), { kto: kto(), przerwij: ctx.mcpReq.signal });

        return { structuredContent: wynik, content: [{ type: 'text' as const, text: JSON.stringify(wynik) }, ...(zrzut ? [{ type: 'image' as const, data: zrzut.base64, mimeType: zrzut.typ }] : [])] };
      } catch (e) {
        if (!(e instanceof BladNarzedzia)) dziennik(n.nazwa, e);

        return { isError: true, content: [{ type: 'text' as const, text: e instanceof BladNarzedzia ? e.message : NASZ_BLAD }] };
      }
    });
  }

  return serwer;
}

const SESJA = 'mcp-session-id';

const NAJWIECEJ_SESJI = 100;

function pamiecSesji() {
  const nazwy = new Map<string, string>();

  return {
    kto: (sesja: string | null): string => {
      const [jedyna] = nazwy.values();

      return (sesja === null ? undefined : nazwy.get(sesja)) ?? (nazwy.size === 1 ? jedyna : undefined) ?? NIEZNANY_AGENT;
    },
    nowa: (kto: string): string => {
      const id = randomUUID();
      const [najdawniejsza] = nazwy.keys();

      if (nazwy.size >= NAJWIECEJ_SESJI && najdawniejsza !== undefined) nazwy.delete(najdawniejsza);
      nazwy.set(id, kto);

      return id;
    },
  };
}

export function mcpPoHttp(opcje: OpcjeMcp): (zapytanie: Request) => Promise<Response> {
  const rozmowca = new AsyncLocalStorage<string>();
  const sesje = pamiecSesji();
  const mcp = createMcpHandler(() => nowySerwer(opcje, () => rozmowca.getStore() ?? NIEZNANY_AGENT), { legacy: 'stateless', maxRequestBodySize: LIMIT_TRESCI, onerror: (e) => dziennik('MCP', e) });

  return async (zapytanie) => {
    if (zapytanie.method !== 'POST') return mcp.fetch(zapytanie);
    const wiadomosc = zJson.parse(await zapytanie.clone().json().catch(() => null));
    const przedstawiony = klientZWiadomosci(wiadomosc);
    const kto = przedstawiony ?? sesje.kto(zapytanie.headers.get(SESJA));
    opcje.polaczono(kto);
    const odpowiedz = await rozmowca.run(kto, () => mcp.fetch(zapytanie));

    if (przedstawiony !== null && jestPrzywitaniem(wiadomosc) && odpowiedz.ok) odpowiedz.headers.set(SESJA, sesje.nowa(przedstawiony));

    return odpowiedz;
  };
}

function strumienZPodgladem(zauwazono: (kto: string) => void): Transform {
  const dekoder = new StringDecoder('utf8');
  let reszta = '';

  return new Transform({
    transform: (kawalek: Buffer, _kodowanie, dalej) => {
      const wiersze = (reszta + dekoder.write(kawalek)).split('\n');
      reszta = wiersze.pop() ?? '';

      for (const wiersz of wiersze) {
        const kto = klientZWiersza(wiersz);

        if (kto !== null) zauwazono(kto);
      }

      dalej(null, kawalek);
    },
  });
}

export function mcpPoStdio(opcje: OpcjeMcp): void {
  let kto = NIEZNANY_AGENT;

  const wejscie = process.stdin.pipe(strumienZPodgladem((nowy) => {
    if (nowy !== kto) opcje.polaczono(nowy);
    kto = nowy;
  }));

  serveStdio(() => nowySerwer(opcje, () => kto), { transport: new StdioServerTransport(wejscie, process.stdout), onerror: (e) => dziennik('MCP', e) });
}
