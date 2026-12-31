import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { BladNarzedzia, INSTRUKCJA, LIMIT_TRESCI, NARZEDZIA, type Dostep, type WynikNarzedzia } from '@strzemie/narzedzia';
import { klientZWiadomosci, NIEZNANY_AGENT } from './klient.ts';

export interface Wykonawca {
  wykonaj(nazwa: string, argumenty: unknown, zlecajacy: { kto: string; przerwij: AbortSignal }): Promise<WynikNarzedzia>;
}

interface OpcjeMcp {
  wykonawca: Wykonawca;
  wersja: string;
  polaczono(kto: string): void;
}

const PAMIEC_LISTY = { ttlMs: 5 * 60 * 1000, cacheScope: 'private' } as const;

const NASZ_BLAD = 'Strzemię nie wykonało polecenia z własnej winy. Szczegóły są w konsoli programu.';

const ADNOTACJE: Record<Dostep, { readOnlyHint: boolean; idempotentHint: boolean }> = {
  odczyt: { readOnlyHint: true, idempotentHint: true }, zapis: { readOnlyHint: false, idempotentHint: false }, otwarcie: { readOnlyHint: false, idempotentHint: false }, widok: { readOnlyHint: false, idempotentHint: true },
};

const dziennik = (co: string, e: unknown): void => console.error(`[agent] ${co}`, e instanceof Error ? `${e.name}\n${e.stack?.split('\n').filter((w) => w.trimStart().startsWith('at ')).slice(0, 6).join('\n') ?? ''}` : typeof e);

function nowySerwer({ wykonawca, wersja }: OpcjeMcp, kto: () => string): McpServer {
  const serwer = new McpServer({ name: 'strzemie', title: 'Strzemię', version: wersja }, {
    instructions: INSTRUKCJA, cacheHints: { 'server/discover': PAMIEC_LISTY, 'tools/list': PAMIEC_LISTY }, logger: { warn: () => {} },
  });

  for (const n of NARZEDZIA) {
    serwer.registerTool(n.nazwa, { title: n.tytul, description: n.opis, inputSchema: n.wejscie, outputSchema: n.wynik, annotations: { ...ADNOTACJE[n.dostep], destructiveHint: false, openWorldHint: false } }, async (argumenty, ctx) => {
      try {
        const { wynik, zrzut } = await wykonawca.wykonaj(n.nazwa, argumenty, { kto: kto(), przerwij: ctx.mcpReq.signal });

        return { structuredContent: wynik, content: [{ type: 'text' as const, text: JSON.stringify(wynik) }, ...(zrzut ? [{ type: 'image' as const, data: zrzut.base64, mimeType: zrzut.typ }] : [])] };
      } catch (e) {
        if (!(e instanceof BladNarzedzia)) dziennik(n.nazwa, e);

        return { isError: true, content: [{ type: 'text' as const, text: e instanceof BladNarzedzia ? e.message : NASZ_BLAD }] };
      }
    });
  }

  return serwer;
}

export function mcpPoHttp(opcje: OpcjeMcp): (zapytanie: Request) => Promise<Response> {
  let ostatni = NIEZNANY_AGENT;
  const mcp = createMcpHandler(() => nowySerwer(opcje, () => ostatni), { legacy: 'stateless', maxRequestBodySize: LIMIT_TRESCI, onerror: (e) => dziennik('MCP', e) });

  return async (zapytanie) => {
    const kto = zapytanie.method === 'POST' ? klientZWiadomosci(await zapytanie.clone().json().catch(() => null)) : null;
    ostatni = kto ?? ostatni;

    if (zapytanie.method === 'POST') opcje.polaczono(ostatni);

    return mcp.fetch(zapytanie);
  };
}

export function mcpPoStdio(opcje: OpcjeMcp): void {
  let kto = NIEZNANY_AGENT;
  const transport = new StdioServerTransport();
  const zacznij = transport.start.bind(transport);
  transport.start = async () => {
    const dalej = transport.onmessage;
    transport.onmessage = (...w) => {
      const nowy = klientZWiadomosci(w[0]);

      if (nowy !== null && nowy !== kto) opcje.polaczono((kto = nowy));
      dalej?.(...w);
    };

    return zacznij();
  };

  serveStdio(() => nowySerwer(opcje, () => kto), { transport, onerror: (e) => dziennik('MCP', e) });
}
