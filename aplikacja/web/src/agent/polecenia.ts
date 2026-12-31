export interface StanAgenta {
  wlaczony: boolean;
  polaczenie: { kto: string; kiedy: string; droga: 'stdio' | 'HTTP' } | null;
  polecenie: readonly string[] | null;
  srodowisko: Readonly<Record<string, string>>;
  plikTokenu: string;
  windows: boolean;
  adres: string;
}

type ZPoleceniem = StanAgenta & { readonly polecenie: readonly string[] };

export const maPolecenie = (s: StanAgenta): s is ZPoleceniem => s.polecenie !== null;

const NAZWA = 'strzemie';

const BEZPIECZNY = /^[\w@%+=:,./-]+$/;

const slowo = (s: string, windows: boolean): string => {
  if (BEZPIECZNY.test(s)) return s;

  return windows ? `"${s}"` : `'${s.replaceAll("'", `'\\''`)}'`;
};

const zmienne = ({ srodowisko }: StanAgenta): string[] => Object.entries(srodowisko).map(([nazwa, wartosc]) => `${nazwa}=${wartosc}`);

const wTerminalu = ({ polecenie, windows }: ZPoleceniem): string => polecenie.map((s) => slowo(s, windows)).join(' ');

const kreskiKtorychPowerShellNieZje = ({ windows }: StanAgenta): string => (windows ? '"--"' : '--');

const opcje = (opcja: string, s: StanAgenta): string => zmienne(s).map((z) => ` ${opcja} ${z}`).join('');

const zeZmiennymi = (s: ZPoleceniem): string => (s.windows || zmienne(s).length === 0 ? wTerminalu(s) : ['/usr/bin/env', ...zmienne(s), wTerminalu(s)].join(' '));

const osobneZmienne = (s: StanAgenta): string => (s.windows && zmienne(s).length > 0 ? `, a jako zmienną środowiskową ${zmienne(s).join(', ')}` : '');

const wPliku = ({ polecenie: [command, ...args], srodowisko }: ZPoleceniem): string => JSON.stringify({ mcpServers: { [NAZWA]: { command, args, ...(Object.keys(srodowisko).length > 0 && { env: srodowisko }) } } }, null, 2);

const naglowek = ({ plikTokenu, windows }: StanAgenta): string => `"Authorization: Bearer $(${windows ? `Get-Content '${plikTokenu.replaceAll("'", "''")}'` : `cat ${slowo(plikTokenu, false)}`})"`;

const W_TERMINALU = (): string => 'Wklej w terminalu';

export interface Program {
  id: string;
  nazwa: string;
  gdzie(s: StanAgenta): string;
  tresc(s: ZPoleceniem): string;
  adresem?(s: StanAgenta): string;
}

export const PROGRAMY: readonly Program[] = [
  {
    id: 'claude', nazwa: 'Claude Code', gdzie: W_TERMINALU, tresc: (s) => `claude mcp add${opcje('-e', s)} --scope user ${NAZWA} ${kreskiKtorychPowerShellNieZje(s)} ${wTerminalu(s)}`,
    adresem: (s) => `claude mcp add --scope user --transport http ${NAZWA} ${s.adres} --header ${naglowek(s)}`,
  },
  { id: 'codex', nazwa: 'Codex', gdzie: W_TERMINALU, tresc: (s) => `codex mcp add${opcje('--env', s)} ${NAZWA} ${kreskiKtorychPowerShellNieZje(s)} ${wTerminalu(s)}` },
  { id: 't3', nazwa: 'T3 Code', gdzie: (s) => `W ustawieniach otwórz Tools, wybierz Add server i wklej to jako polecenie${osobneZmienne(s)}`, tresc: zeZmiennymi },
  { id: 'antigravity', nazwa: 'Antigravity', gdzie: W_TERMINALU, tresc: (s) => `agy mcp add${opcje('-e', s)} ${NAZWA} ${kreskiKtorychPowerShellNieZje(s)} ${wTerminalu(s)}` },
  { id: 'inny', nazwa: 'Inny program', gdzie: () => 'Wklej do pliku z serwerami MCP tego programu', tresc: wPliku },
];

export const programy = (s: StanAgenta): readonly Program[] => (maPolecenie(s) ? PROGRAMY : PROGRAMY.filter((p) => p.adresem));
