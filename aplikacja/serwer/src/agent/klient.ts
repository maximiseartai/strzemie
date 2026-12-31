import { z } from 'zod';

const INFORMACJA_KLIENTA = 'io.modelcontextprotocol/clientInfo';

const NAZWY: Record<string, string> = { 'claude-code': 'Claude Code', 'claude-ai': 'Claude Desktop', 'codex-mcp-client': 'Codex', opencode: 'OpenCode', antigravity: 'Antigravity', cursor: 'Cursor', 'github-copilot': 'Copilot', 't3-code': 'T3 Code' };

export const NIEZNANY_AGENT = 'agent bez nazwy';

const zNazwany = z.object({ name: z.string() });

const zWiadomosc = z.object({ params: z.object({ clientInfo: zNazwany.optional(), _meta: z.record(z.string(), z.unknown()).optional() }) });

export const ladnaNazwa = (name: string): string => NAZWY[name.toLowerCase()] ?? (name.replace(/[^\p{L}\p{N} ._/-]/gu, '').trim().slice(0, 60) || NIEZNANY_AGENT);

export function klientZWiadomosci(wiadomosc: unknown): string | null {
  const w = zWiadomosc.safeParse(wiadomosc);

  if (!w.success) return null;
  const nowy = zNazwany.safeParse(w.data.params._meta?.[INFORMACJA_KLIENTA]);
  const klient = nowy.success ? nowy.data : w.data.params.clientInfo;

  return klient ? ladnaNazwa(klient.name) : null;
}
