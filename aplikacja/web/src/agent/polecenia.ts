export interface StanAgenta {
  wlaczony: boolean;
  polaczenie: { kto: string; kiedy: string; droga: 'stdio' | 'HTTP' } | null;
  polecenie: readonly string[];
  plikTokenu: string;
  windows: boolean;
  adres: string;
}

const NAZWA = 'strzemie';

const BEZPIECZNY = /^[\w@%+=:,./-]+$/;

const slowo = (s: string, windows: boolean): string => {
  if (BEZPIECZNY.test(s)) return s;

  return windows ? `"${s}"` : `'${s.replaceAll("'", `'\\''`)}'`;
};

const wTerminalu = ({ polecenie, windows }: StanAgenta): string => polecenie.map((s) => slowo(s, windows)).join(' ');

const wPliku = ({ polecenie: [command, ...args] }: StanAgenta): string => JSON.stringify({ mcpServers: { [NAZWA]: { command, args } } }, null, 2);

const naglowek = ({ plikTokenu, windows }: StanAgenta): string => `"Authorization: Bearer $(${windows ? `Get-Content '${plikTokenu.replaceAll("'", "''")}'` : `cat ${slowo(plikTokenu, false)}`})"`;

export interface Program {
  id: string;
  nazwa: string;
  gdzie: string;
  tresc(s: StanAgenta): string;
  adresem?(s: StanAgenta): string;
}

export const PROGRAMY: readonly Program[] = [
  {
    id: 'claude', nazwa: 'Claude Code', gdzie: 'Wklej w terminalu', tresc: (s) => `claude mcp add --scope user ${NAZWA} -- ${wTerminalu(s)}`,
    adresem: (s) => `claude mcp add --scope user --transport http ${NAZWA} ${s.adres} --header ${naglowek(s)}`,
  },
  { id: 'codex', nazwa: 'Codex', gdzie: 'Wklej w terminalu', tresc: (s) => `codex mcp add ${NAZWA} -- ${wTerminalu(s)}` },
  { id: 't3', nazwa: 'T3 Code', gdzie: 'W ustawieniach otwórz Tools, wybierz Add server i wklej to jako polecenie', tresc: wTerminalu },
  { id: 'antigravity', nazwa: 'Antigravity', gdzie: 'Wklej w terminalu', tresc: (s) => `agy mcp add ${NAZWA} -- ${wTerminalu(s)}` },
  { id: 'inny', nazwa: 'Inny program', gdzie: 'Wklej do pliku z serwerami MCP tego programu', tresc: wPliku },
];
