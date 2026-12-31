import { zJson, type Json } from '@strzemie/edycja/json';
import { z } from 'zod';

const INFORMACJA_KLIENTA = 'io.modelcontextprotocol/clientInfo';

const NAZWY = new Map([['claude-code', 'Claude Code'], ['claude-ai', 'Claude Desktop'], ['codex-mcp-client', 'Codex'], ['opencode', 'OpenCode'], ['antigravity', 'Antigravity'], ['cursor', 'Cursor'], ['github-copilot', 'Copilot'], ['t3-code', 'T3 Code']]);

export const NIEZNANY_AGENT = 'agent bez nazwy';

const zNazwany = z.object({ name: z.string() });

const zZMeta = z.object({ params: z.object({ _meta: z.object({ [INFORMACJA_KLIENTA]: zNazwany }) }) }).transform(({ params: { _meta: meta } }) => meta[INFORMACJA_KLIENTA]);

const zPrzywitania = z.object({ params: z.object({ clientInfo: zNazwany }) }).transform((w) => w.params.clientInfo);

const zKlient = z.union([zZMeta, zPrzywitania]);

export const ladnaNazwa = (name: string): string => NAZWY.get(name.toLowerCase()) ?? (name.replace(/[^\p{L}\p{N} ._/-]/gu, '').trim().slice(0, 60) || NIEZNANY_AGENT);

export const jestPrzywitaniem = (wiadomosc: Json): boolean => zPrzywitania.safeParse(wiadomosc).success;

export function klientZWiadomosci(wiadomosc: Json): string | null {
  const klient = zKlient.safeParse(wiadomosc);

  return klient.success ? ladnaNazwa(klient.data.name) : null;
}

const zWiersza = z.string().transform((wiersz, ctx) => {
  try {
    return zJson.parse(JSON.parse(wiersz));
  } catch {
    ctx.addIssue({ code: 'custom', message: 'To nie jest JSON.' });

    return z.NEVER;
  }
});

export function klientZWiersza(wiersz: string): string | null {
  const wiadomosc = zWiersza.safeParse(wiersz);

  return wiadomosc.success ? klientZWiadomosci(wiadomosc.data) : null;
}
