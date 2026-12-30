/**
 * Klient MCP bez modelu językowego. MCP to JSON-RPC 2.0 po jednej wiadomości w wierszu: program po drugiej stronie ogłasza narzędzia,
 * a my wołamy je tak, jak każdą inną funkcję. Opis: https://modelcontextprotocol.io/specification.
 * Na prośby serwera o odpowiedź modelu odmawiamy, bo żadnego modelu tu nie ma.
 */

/** Droga, którą płyną wiersze. Proces na tym samym komputerze daje ją `uruchomSerwer` z `node.ts`. */
export interface Lacze {
  wyslij(wiersz: string): void;
  /** Woła `wiersz` przy każdej wiadomości, a `koniec`, gdy druga strona zniknie. */
  sluchaj(wiersz: (w: string) => void, koniec: (powod: string) => void): void;
  zamknij(): void;
}

export interface Narzedzie {
  name: string;
  description?: string;
  inputSchema: { properties?: Record<string, { type?: string | string[] }>; required?: string[] };
}

export interface KlientMcp {
  serwer: { name: string; version: string };
  narzedzia: readonly Narzedzie[];
  /** Tekst odpowiedzi. Błąd narzędzia jest wyjątkiem z jego treścią. @param limit ms, bo w Soldisie jedno wywołanie potrafi trwać minutę */
  wywolaj(nazwa: string, argumenty: Record<string, unknown>, limit?: number): Promise<string>;
  zamknij(): void;
}

const WERSJA = '2025-06-18';
const LIMIT = 180_000;
const NIE_MA_METODY = -32601;

interface Wiadomosc {
  id?: number | string;
  method?: string;
  result?: unknown;
  error?: { code: number; message: string };
}

export async function polaczMcp(lacze: Lacze, limitStartu = 60_000): Promise<KlientMcp> {
  const czekaja = new Map<number, { gotowe: (w: unknown) => void; blad: (e: Error) => void }>();
  let numer = 0;
  let zamkniete: string | null = null;
  const wyslij = (w: object) => lacze.wyslij(JSON.stringify({ jsonrpc: '2.0', ...w }));

  lacze.sluchaj((wiersz) => {
    let w: Wiadomosc;
    try {
      w = JSON.parse(wiersz) as Wiadomosc;
    } catch {
      return; // Program dopisał na wyjściu coś od siebie.
    }
    if (w.method !== undefined) {
      if (w.id === undefined) return;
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

  const pytaj = <T>(method: string, params: object, limit: number): Promise<T> => new Promise((gotowe, blad) => {
    if (zamkniete !== null) { blad(new Error(zamkniete)); return; }
    const id = ++numer;
    const zegar = setTimeout(() => {
      czekaja.delete(id);
      wyslij({ method: 'notifications/cancelled', params: { requestId: id, reason: 'Minął czas oczekiwania.' } });
      blad(new Error(`Program nie odpowiedział w ${Math.round(limit / 1000)} s.`));
    }, limit);
    czekaja.set(id, { gotowe: (w) => { clearTimeout(zegar); gotowe(w as T); }, blad: (e) => { clearTimeout(zegar); blad(e); } });
    wyslij({ id, method, params });
  });

  try {
    const { serverInfo } = await pytaj<{ serverInfo: KlientMcp['serwer'] }>('initialize', { protocolVersion: WERSJA, capabilities: {}, clientInfo: { name: 'strzemie', version: '1' } }, limitStartu);
    wyslij({ method: 'notifications/initialized' });
    const narzedzia: Narzedzie[] = [];
    let cursor: string | undefined;
    do {
      const strona: { tools: Narzedzie[]; nextCursor?: string } = await pytaj('tools/list', cursor === undefined ? {} : { cursor }, limitStartu);
      narzedzia.push(...strona.tools);
      cursor = strona.nextCursor;
    } while (cursor !== undefined);
    return {
      serwer: serverInfo, narzedzia, zamknij: () => lacze.zamknij(),
      async wywolaj(name, argumenty, limit = LIMIT) {
        const w = await pytaj<{ content?: { type: string; text?: string }[]; isError?: boolean }>('tools/call', { name, arguments: argumenty }, limit);
        const tekst = (w.content ?? []).flatMap((c) => (c.type === 'text' ? [c.text ?? ''] : [])).join('\n');
        if (w.isError) throw new Error(tekst || `Narzędzie ${name} zgłosiło błąd.`);
        return tekst;
      },
    };
  } catch (e) {
    lacze.zamknij();
    throw e;
  }
}
