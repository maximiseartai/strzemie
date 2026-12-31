import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import type { StanAgenta } from '@strzemie/narzedzia/okno';
import { PROGRAMY, programy } from '../src/agent/polecenia.ts';

const stan = (katalog: string, windows = false) => ({
  wlaczony: true, polaczenie: null, polecenie: ['/opt/node', `${katalog}/agent.mjs`, katalog], srodowisko: {}, plikTokenu: `${katalog}/agent-token.txt`, windows, adres: 'http://localhost:4310/mcp', okna: 0,
}) satisfies StanAgenta;

const ZMIENNA = 'ELECTRON_RUN_AS_NODE=1';

const zAplikacji = (katalog: string, windows = false) => ({ ...stan(katalog, windows), srodowisko: { ELECTRON_RUN_AS_NODE: '1' } }) satisfies StanAgenta;

const program = (id: string) => PROGRAMY.find((p) => p.id === id)!;

const TRUDNE = ["/home/Jan Kowalski/Strzemię", "/tmp/O'Neil/$HOME `id`", '/zwykly/katalog'];

const wPowloce = (polecenie: string): string[] => execFileSync('/bin/sh', ['-c', `claude() { printf '%s\\n' "$@"; }; codex() { claude "$@"; }; agy() { claude "$@"; }; cat() { printf TOKEN; }; ${polecenie}`], { encoding: 'utf8' }).trimEnd().split('\n');

describe.each(TRUDNE)('polecenie do wklejenia, katalog %s', (katalog) => {
  it.each(['claude', 'codex', 'antigravity'])('%s dostaje ścieżki w całości', (id) => {
    const slowa = wPowloce(program(id).tresc(stan(katalog)));
    expect(slowa.slice(slowa.indexOf('--') + 1)).toEqual(['/opt/node', `${katalog}/agent.mjs`, katalog]);
  });
  it.each([['claude', ['-e', ZMIENNA, '--scope', 'user', 'strzemie']], ['codex', ['--env', ZMIENNA, 'strzemie']], ['antigravity', ['-e', ZMIENNA, 'strzemie']]])('%s w aplikacji na komputer dostaje też zmienną, w kolejności, którą rozumie', (id, przed) => {
    const slowa = wPowloce(program(id).tresc(zAplikacji(katalog)));
    const kreski = slowa.indexOf('--');
    expect(slowa.slice(2, kreski)).toEqual(['add', ...przed].slice(1));
    expect(slowa.slice(kreski + 1)).toEqual(['/opt/node', `${katalog}/agent.mjs`, katalog]);
  });
  it('T3 Code w aplikacji na komputer dostaje jedno polecenie, które samo ustawia zmienną', () => {
    const s = { ...zAplikacji(katalog), polecenie: [process.execPath, '-e', 'console.log(process.env.ELECTRON_RUN_AS_NODE, process.argv[1])', katalog] };
    expect(wPowloce(program('t3').tresc(s))).toEqual([`1 ${katalog}`]);
  });
  it('adres dostaje token z pliku, a samego tokenu w poleceniu nie ma', () => {
    expect(wPowloce(program('claude').adresem!(stan(katalog))).slice(-2)).toEqual(['--header', 'Authorization: Bearer TOKEN']);
  });
  it('plik ustawień to poprawny JSON', () => {
    const wpis = { command: '/opt/node', args: [`${katalog}/agent.mjs`, katalog] };
    expect(JSON.parse(program('inny').tresc(stan(katalog)))).toEqual({ mcpServers: { strzemie: wpis } });
    expect(JSON.parse(program('inny').tresc(zAplikacji(katalog)))).toEqual({ mcpServers: { strzemie: { ...wpis, env: { ELECTRON_RUN_AS_NODE: '1' } } } });
  });
});

it('Windows: ścieżka ze spacją jest w cudzysłowie, a token czyta PowerShell', () => {
  const s = { ...stan('x', true), polecenie: ['C:\\Program Files\\nodejs\\node.exe', 'C:\\Strzemie\\agent.mjs'], plikTokenu: "C:\\Users\\Jan O'Neil\\agent-token.txt" };
  expect(program('claude').tresc(s)).toBe('claude mcp add --scope user strzemie "--" "C:\\Program Files\\nodejs\\node.exe" "C:\\Strzemie\\agent.mjs"');
  expect(program('claude').adresem!(s)).toContain(`"Authorization: Bearer $(Get-Content 'C:\\Users\\Jan O''Neil\\agent-token.txt')"`);
});

it('Windows: gdy PowerShell zje kreski, opcje dalej stoją przed nazwą, więc Claude Code je rozumie', () => {
  const slowa = program('claude').tresc(zAplikacji('x', true)).replace(' "--"', '').split(' ');
  expect(slowa.slice(slowa.indexOf('strzemie') + 1).filter((s) => s.startsWith('-'))).toEqual([]);
  expect(slowa.slice(0, slowa.indexOf('strzemie'))).toEqual(['claude', 'mcp', 'add', '-e', ZMIENNA, '--scope', 'user']);
});

it('Windows: T3 Code nie zna /usr/bin/env, więc zmienną podaje się osobno', () => {
  expect(program('t3').tresc(zAplikacji('x', true))).toBe('/opt/node x/agent.mjs x');
  expect(program('t3').gdzie(zAplikacji('x', true))).toContain(ZMIENNA);
  expect(program('t3').gdzie(stan('x', true))).not.toContain('zmienn');
});

it('Strzemię bez instalacji pokazuje tylko program, który łączy się adresem', () => {
  expect(programy({ ...zAplikacji('x'), polecenie: null }).map((p) => p.id)).toEqual(['claude']);
  expect(programy(zAplikacji('x'))).toEqual(PROGRAMY);
});
