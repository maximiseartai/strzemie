/**
 * Klient MCP bez modelu językowego. MCP to JSON-RPC 2.0 po jednej wiadomości w wierszu: program po drugiej stronie ogłasza narzędzia,
 * a my wołamy je tak, jak każdą inną funkcję. Opis: https://modelcontextprotocol.io/specification.
 * Na prośby serwera o odpowiedź modelu odmawiamy, bo żadnego modelu tu nie ma.
 */

import { odczytaj, odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

export interface PolaZapytania {
  readonly [pole: string]: z.core.util.JSONType | PolaZapytania | undefined;
}

/** Droga, którą płyną wiersze. Proces na tym samym komputerze daje ją `uruchomSerwer` z `node.ts`. */
export interface Lacze {
  wyslij(wiersz: string): void;
  /** Woła `wiersz` przy każdej wiadomości, a `koniec`, gdy druga strona zniknie. */
  sluchaj(wiersz: (w: string) => void, koniec: (powod: string) => void): void;
  zamknij(): void;
}

const zNarzedzie = z.object({
  name: z.string(),
  description: z.string().optional(),
  inputSchema: z.object({ properties: z.record(z.string(), z.object({ type: z.union([z.string(), z.array(z.string())]).optional() })).optional(), required: z.array(z.string()).optional() }),
});

export type Narzedzie = z.infer<typeof zNarzedzie>;

export interface KlientMcp {
  serwer: { name: string; version: string };
  narzedzia: readonly Narzedzie[];
  /** Tekst odpowiedzi. Błąd narzędzia jest wyjątkiem z jego treścią. @param limit ms, bo w Soldisie jedno wywołanie potrafi trwać minutę */
  wywolaj(nazwa: string, argumenty: PolaZapytania, limit?: number): Promise<string>;
  zamknij(): void;
}

const WERSJA = '2025-06-18';
const LIMIT = 180_000;
const NIE_MA_METODY = -32601;

const zWiadomosc = z.object({ id: z.union([z.number(), z.string()]).nullish(), method: z.string().optional(), result: z.unknown().optional(), error: z.object({ message: z.string() }).optional() });

const zPrzywitanie = z.object({ serverInfo: z.object({ name: z.string(), version: z.string() }) });

const zStronaNarzedzi = z.object({ tools: z.array(zNarzedzie), nextCursor: z.string().optional() });

const zWynikNarzedzia = z.object({ content: z.array(z.object({ type: z.string(), text: z.string().optional() })).default([]), isError: z.boolean().default(false) });

interface Pytanie {
  readonly method: string;
  readonly params: PolaZapytania;
  readonly limit: number;
}

export async function polaczMcp(lacze: Lacze, limitStartu = 60_000): Promise<KlientMcp> {
  const czekaja = new Map<number, { gotowe: (w: unknown) => void; blad: (e: Error) => void }>();
  let numer = 0;
  let zamkniete: string | null = null;
  const wyslij = (w: PolaZapytania) => lacze.wyslij(JSON.stringify({ jsonrpc: '2.0', ...w }));

  lacze.sluchaj((wiersz) => {
    const wiadomosc = odczytajJson(zWiadomosc, wiersz);

    if (!wiadomosc.ok) return;
    const w = wiadomosc.dane;

    if (w.method !== undefined) {
      if (w.id === undefined || w.id === null) return;
      wyslij(w.method === 'ping' ? { id: w.id, result: {} } : { id: w.id, error: { code: NIE_MA_METODY, message: 'Tego klient nie obsługuje.' } });
      return;
    }
    const c = czekaja.get(Number(w.id));
    if (!c) return;
    czekaja.delete(Number(w.id));
    if (w.error) c.blad(new Error(w.error.message)); else c.gotowe(w.result);
  }, (powod) => {
    zamkniete = powod;
    for (const c of czekaja.values()) c.blad(new Error(powod));
    czekaja.clear();
  });

  const pytaj = <Schemat extends z.ZodType>(schemat: Schemat, { method, params, limit }: Pytanie): Promise<z.output<Schemat>> => new Promise((gotowe, blad) => {
    if (zamkniete !== null) { blad(new Error(zamkniete)); return; }
    const id = ++numer;
    const zegar = setTimeout(() => {
      czekaja.delete(id);
      wyslij({ method: 'notifications/cancelled', params: { requestId: id, reason: 'Minął czas oczekiwania.' } });
      blad(new Error(`Program nie odpowiedział w ${Math.round(limit / 1000)} s.`));
    }, limit);
    czekaja.set(id, { gotowe: (w) => {
        clearTimeout(zegar);
        const wynik = odczytaj(schemat, w);

        if (wynik.ok) gotowe(wynik.dane);
        else blad(new Error(`Program odpowiedział na ${method} czymś innym, niż mówi umowa. ${wynik.powod}`));
      }, blad: (e) => { clearTimeout(zegar); blad(e); } });
    wyslij({ id, method, params });
  });

  try {
    const { serverInfo } = await pytaj(zPrzywitanie, { method: 'initialize', params: { protocolVersion: WERSJA, capabilities: {}, clientInfo: { name: 'strzemie', version: '1' } }, limit: limitStartu });
    wyslij({ method: 'notifications/initialized' });
    const narzedzia: Narzedzie[] = [];
    let cursor: string | undefined;
    do {
      const strona: z.infer<typeof zStronaNarzedzi> = await pytaj(zStronaNarzedzi, { method: 'tools/list', params: cursor === undefined ? {} : { cursor }, limit: limitStartu });
      narzedzia.push(...strona.tools);
      cursor = strona.nextCursor;
    } while (cursor !== undefined);
    return {
      serwer: serverInfo, narzedzia, zamknij: () => lacze.zamknij(),
      async wywolaj(name, argumenty, limit = LIMIT) {
        const w = await pytaj(zWynikNarzedzia, { method: 'tools/call', params: { name, arguments: argumenty }, limit });
        const tekst = w.content.flatMap((c) => (c.type === 'text' ? [c.text ?? ''] : [])).join('\n');

        if (w.isError) throw new Error(tekst || `Narzędzie ${name} zgłosiło błąd.`);
        return tekst;
      },
    };
  } catch (e) {
    lacze.zamknij();
    throw e;
  }
}
