import type { CallToolResult } from '@modelcontextprotocol/client';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import type { Page } from '@playwright/test';
import type { PolaJson } from '@strzemie/edycja/json';
import { z } from 'zod';
import { expect, nazwaBelki, test, zacznijOdBelki, zMenu, type Miejsce } from './aplikacja.ts';

const zPlikUstawien = z.object({ mcpServers: z.object({ strzemie: z.object({ command: z.string(), args: z.array(z.string()), env: z.record(z.string(), z.string()) }) }) });

const zZmienione = z.object({ wersja: z.string(), zmiany: z.array(z.string()) });

const zStan = z.object({ wersja: z.string(), gdzie: z.string() });

const zLink = z.object({ link: z.string() });

type Wynik = Pick<CallToolResult, 'isError' | 'structuredContent' | 'content'>;

const naglowek = (okno: Page) => okno.getByRole('heading', { level: 1 });

async function polecenieZeStrony(okno: Page) {
  await okno.getByRole('navigation', { name: 'Program' }).getByRole('button', { name: 'Inny program' }).click();

  return zPlikUstawien.parse(JSON.parse(await okno.getByRole('region', { name: 'Inny program' }).locator('pre').innerText())).mcpServers.strzemie;
}

async function agent({ command, args, env }: Awaited<ReturnType<typeof polecenieZeStrony>>, miejsce: Miejsce) {
  const k = new Client({ name: 'claude-code', version: '1' }, { versionNegotiation: { mode: 'auto' } });
  await k.connect(new StdioClientTransport({ command, args, env: { ...miejsce.env, ...env }, stderr: 'ignore' }));

  return { wolaj: (name: string, argumenty: PolaJson = {}): Promise<Wynik> => k.callTool({ name, arguments: argumenty }), zamknij: () => k.close() };
}

test('agent łączy się poleceniem ze strony „Agent”, zmienia belkę w oknie i oddaje link do programu', async ({ otworz, miejsce }) => {
  const { okno, zamknij } = await otworz();
  await zacznijOdBelki(okno);
  await nazwaBelki(okno).click();
  await okno.getByRole('menuitem', { name: 'Agent', exact: true }).click();
  await expect(naglowek(okno)).toHaveText('Agent jest wyłączony');
  await okno.getByRole('button', { name: 'Włącz agenta' }).click();
  await expect(naglowek(okno)).toHaveText('Agent jest włączony i czeka na połączenie');

  const a = await agent(await polecenieZeStrony(okno), miejsce);
  await expect.poll(async () => zStan.safeParse((await a.wolaj('stan')).structuredContent).data?.gdzie).toMatch(/^w oknie Strzemienia/);
  const { wersja } = zStan.parse((await a.wolaj('stan')).structuredContent);
  const po = zZmienione.parse((await a.wolaj('zmien', { wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 450 }] })).structuredContent);
  expect(po.zmiany).toEqual(['wysokość przekroju 500 → 450 mm']);
  await expect(okno.getByRole('region', { name: 'Zmiany agenta' }).getByText('wysokość przekroju 500 → 450 mm')).toBeVisible();
  await expect(naglowek(okno)).toHaveText('Ostatnio połączył się Claude Code');
  expect(zLink.parse((await a.wolaj('oddaj', { format: 'link' })).structuredContent).link).toMatch(/^strzemie:\/\/app\/#belka=[\w-]+$/);

  await zamknij();
  const poZamknieciu = await a.wolaj('stan');
  expect(poZamknieciu.isError).toBe(true);
  expect(JSON.stringify(poZamknieciu.content)).toContain('Strzemię zostało zamknięte');
  await a.zamknij();
});

test('Agent jest też w menu systemu', async ({ odSrodka }) => {
  const { app, okno } = await odSrodka();
  await zacznijOdBelki(okno);
  await zMenu(app, 'agent');
  await expect(naglowek(okno)).toHaveText('Agent jest wyłączony');
});
