import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { PROGRAMY, type StanAgenta } from '../src/agent/polecenia.ts';

const stan = (katalog: string, windows = false): StanAgenta => ({
  wlaczony: true, polaczenie: null, polecenie: ['/opt/node', `${katalog}/agent.mjs`, katalog], plikTokenu: `${katalog}/agent-token.txt`, windows, adres: 'http://localhost:4310/mcp',
});

const program = (id: string) => PROGRAMY.find((p) => p.id === id)!;

const TRUDNE = ["/home/Jan Kowalski/Strzemię", "/tmp/O'Neil/$HOME `id`", '/zwykly/katalog'];

describe.each(TRUDNE)('polecenie do wklejenia, katalog %s', (katalog) => {
  const wPowloce = (polecenie: string): string[] => execFileSync('/bin/sh', ['-c', `claude() { printf '%s\\n' "$@"; }; codex() { claude "$@"; }; agy() { claude "$@"; }; cat() { printf TOKEN; }; ${polecenie}`], { encoding: 'utf8' }).trimEnd().split('\n');
  it.each(['claude', 'codex', 'antigravity'])('%s dostaje ścieżki w całości', (id) => {
    const slowa = wPowloce(program(id).tresc(stan(katalog)));
    expect(slowa.slice(slowa.indexOf('--') + 1)).toEqual(['/opt/node', `${katalog}/agent.mjs`, katalog]);
  });
  it('adres dostaje token z pliku, a samego tokenu w poleceniu nie ma', () => {
    expect(wPowloce(program('claude').adresem!(stan(katalog))).slice(-2)).toEqual(['--header', 'Authorization: Bearer TOKEN']);
  });
  it('plik ustawień to poprawny JSON', () => {
    expect(JSON.parse(program('inny').tresc(stan(katalog)))).toEqual({ mcpServers: { strzemie: { command: '/opt/node', args: [`${katalog}/agent.mjs`, katalog] } } });
  });
});

it('Windows: ścieżka ze spacją jest w cudzysłowie, a token czyta PowerShell', () => {
  const s = { ...stan('x', true), polecenie: ['C:\\Program Files\\nodejs\\node.exe', 'C:\\Strzemie\\agent.mjs'], plikTokenu: "C:\\Users\\Jan O'Neil\\agent-token.txt" };
  expect(program('claude').tresc(s)).toBe('claude mcp add --scope user strzemie -- "C:\\Program Files\\nodejs\\node.exe" "C:\\Strzemie\\agent.mjs"');
  expect(program('claude').adresem!(s)).toContain(`"Authorization: Bearer $(Get-Content 'C:\\Users\\Jan O''Neil\\agent-token.txt')"`);
});
