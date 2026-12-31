import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import type { Page } from '@playwright/test';
import type { Teczka } from '@strzemie/strop';
import { doDruku, expect, menuBelki, odpowiedz, test, zMenu, type Serwer } from './zaplecze.ts';

const AGENT = resolve(import.meta.dirname, '../../serwer/dist/agent.mjs');

type Dane = Record<string, any>;

async function wlacz(page: Page): Promise<void> {
  await zMenu(page, 'Agent');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent jest wyłączony');
  await page.getByRole('button', { name: 'Włącz agenta' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent jest włączony i czeka na połączenie');
}

async function klient(serwer: Serwer) {
  const k = new Client({ name: 'claude-code', version: '1' }, { versionNegotiation: { mode: 'auto' } });
  await k.connect(new StdioClientTransport({ command: process.execPath, args: [AGENT, resolve(serwer.plikAgenta, '..')], stderr: 'ignore' }));

  const wolaj = async (name: string, args: Dane = {}): Promise<Dane> => {
    const w = (await k.callTool({ name, arguments: args })) as { structuredContent?: Dane; isError?: boolean; content: { text?: string }[] };
    expect(w.isError ?? false, w.content[0]?.text).toBe(false);

    return { ...w.structuredContent, obraz: w.content.find((c) => 'data' in c) };
  };

  const odmowa = async (name: string, args: Dane = {}): Promise<string> => {
    const w = (await k.callTool({ name, arguments: args })) as { isError?: boolean; content: { text?: string }[] };

    return w.isError ? w.content[0]?.text ?? '' : `${name} nie odmówił`;
  };

  return { wolaj, odmowa, zamknij: () => k.close() };
}

test('od rozmowy do ekranu: agent tworzy strop, zmienia go, dobiera pręty, pokazuje i cofa', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const stan = await a.wolaj('stan');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ostatnio połączył się Claude Code');
  const nowy = await a.wolaj('dokument', { wersja: stan.wersja, zrob: { co: 'nowy', rodzaj: 'strop', wymiary: { dlugosc: 20, szerokosc: 13 }, nazwa: 'Strop 20 na 13' } });
  await expect(menuBelki(page)).toHaveText('Strop 20 na 13');
  const po = await a.wolaj('zmien', { wersja: nowy.wersja, dzialania: [{ co: 'ustaw', gdzie: 'obciazenieZmienne', wartosc: 3 }] });
  const propozycja = await a.wolaj('dobierz', { czego: 'wymiary' });
  const dobrany = await a.wolaj('zmien', { wersja: po.wersja, dzialania: [{ co: 'przyjmij', propozycja: propozycja.propozycje[0].propozycja }] });
  expect(dobrany.po.spelnione).toBe(true);
  await expect(odpowiedz(page)).toHaveText('Cały strop spełnia warunki');
  await expect.poll(async () => ((await serwer.projekt()) as unknown as Teczka).elementy?.find((e) => e.id === 'slup')).toHaveProperty('slup.zbrojenie');

  await a.wolaj('oddaj', { format: 'notka' });
  await expect(page.getByRole('region', { name: 'Podgląd opisu' }).getByText(/Z pomocą agenta AI \(Claude Code\).*obciążenie zmienne 5 → 3 kN\/m²/)).toBeVisible();
  await page.getByRole('button', { name: 'Zamknij opis' }).click();

  const ekran = await a.wolaj('ekran', { wersja: dobrany.wersja, otworz: 'zebro' });
  expect(ekran.otwartyElement).toMatch(/^zebro/);
  const wOtwartym = await a.wolaj('zmien', { wersja: ekran.wersja, dzialania: [{ co: 'ustaw', element: 'zebro', gdzie: 'przekroj.h', wartosc: 550 }] });
  await expect(page.getByRole('button', { name: /^Kształt/ })).toContainText('550');
  expect((await a.wolaj('stan')).ekran.otwartyElement).toMatch(/^zebro/);
  await a.wolaj('zmien', { wersja: wOtwartym.wersja, dzialania: [{ co: 'cofnij' }] });
  await expect(page.getByRole('button', { name: /^Kształt/ })).not.toContainText('550');
  await a.zamknij();
});

test('otwarty rygiel ramy zostaje otwarty po zmianie agenta, a werdykt jest ten sam co na ekranie', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const rama = await a.wolaj('dokument', { wersja: (await a.wolaj('stan')).wersja, zrob: { co: 'nowy', rodzaj: 'rama' } });
  const { wersja } = await a.wolaj('ekran', { wersja: rama.wersja, otworz: 'CD' });
  await expect(page.getByRole('button', { name: /^Kształt/ })).toContainText('700');
  await a.wolaj('zmien', { wersja, dzialania: [{ co: 'ustaw', element: 'CD', gdzie: 'przekroj.h', wartosc: 600 }, { co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'CD', q: 15, dzialanie: 'snieg' } }] });
  await expect(page.getByRole('button', { name: /^Kształt/ })).toContainText('600');
  expect((await a.wolaj('stan')).ekran.otwartyElement).toMatch(/^CD/);
  const { werdykt } = await a.wolaj('stan', { element: 'CD' });
  await expect(odpowiedz(page)).toHaveText(`Rygiel CD wytrzyma, zapas ${Math.round(werdykt.zapas.wartosc)}%`);
  await a.zamknij();
});

test('przy zadaniu od prowadzącego agent niczego nie liczy, nie pokazuje i nie zmienia', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const { wersja } = await a.wolaj('zadanie', { wersja: (await a.wolaj('stan')).wersja, zakresy: [{ pole: 'przeslo:0', od: 5, do: 8, co: 0.1 }], pytania: ['M_Ed'] });
  await page.getByRole('button', { name: /^Klucz/ }).click();
  await page.getByRole('button', { name: 'Zobacz numer 1 tak jak student' }).click();
  await expect(page.getByRole('list', { name: 'Twoje liczby' })).toBeVisible();

  for (const [nazwa, args] of [
    ['stan', {}], ['policz', { pytanie: { o: 'sily' } }], ['dobierz', { czego: 'zbrojenie' }], ['oddaj', { format: 'link' }], ['ekran', { wersja, widok: 'obliczenia' }], ['zadanie', { wersja, klucz: 1 }],
    ['zmien', { wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 600 }] }], ['dokument', { wersja, zrob: { co: 'nowy', rodzaj: 'belka' } }],
  ] as const) expect(await a.odmowa(nazwa, args)).toMatch(/zadanie od prowadzącego/);
  await a.zamknij();
});

test('agent oddaje obraz bryły, a zmiana trafia na wydruk', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const { wersja } = await a.wolaj('zmien', { wersja: (await a.wolaj('stan')).wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 650 }] });
  const widok = await a.wolaj('ekran', { wersja, strona: 'dokument', widok: '3d', kolory: 'ugiecie', zrzut: true });
  expect(widok.obraz?.data.length).toBeGreaterThan(5000);

  if (process.env.STRZEMIE_ZRZUTY) writeFileSync(`${process.env.STRZEMIE_ZRZUTY}/obraz-dla-agenta.png`, Buffer.from(widok.obraz.data, 'base64'));
  await doDruku(page, 'Notka z obliczeniami');
  await expect(page.getByRole('region', { name: 'Podgląd notki' }).getByText(/Z pomocą agenta AI \(Claude Code\).*wysokość przekroju .* → 650 mm/)).toBeVisible();
  await a.zamknij();
});

test('strona Agent: polecenie dla każdego programu, ostatnie zmiany, wyłącznik i dostępność', async ({ page, serwer }) => {
  await page.goto('/');
  await zMenu(page, 'Agent');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent jest wyłączony');

  const bezNaruszen = async () => {
    await expect(page.getByRole('menu')).toHaveCount(0);
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([]);
  };

  await bezNaruszen();
  await page.getByRole('button', { name: 'Włącz agenta' }).click();
  const programy = page.getByRole('navigation', { name: 'Program' });

  for (const [nazwa, wzor] of [['Claude Code', /^claude mcp add --scope user strzemie -- .*agent\.mjs/], ['Codex', /^codex mcp add strzemie -- /], ['T3 Code', /agent\.mjs/], ['Antigravity', /^agy mcp add strzemie -- /], ['Inny program', /"mcpServers"/]] as const) {
    await programy.getByRole('button', { name: nazwa }).click();
    await expect(page.getByRole('region', { name: nazwa }).locator('pre').first()).toHaveText(wzor);
  }

  await programy.getByRole('button', { name: 'Claude Code' }).click();
  await page.getByText('Połącz adresem').click();
  await expect(page.locator('details pre')).toHaveText(/--transport http strzemie http:\/\/localhost:\d+\/mcp --header "Authorization: Bearer \$\(/);
  const { token } = JSON.parse(readFileSync(serwer.plikAgenta, 'utf8')) as { token: string };
  expect(await page.content()).not.toContain(token);
  await page.getByRole('button', { name: 'Wymień token' }).click();
  await expect.poll(() => (JSON.parse(readFileSync(serwer.plikAgenta, 'utf8')) as { token: string }).token).not.toBe(token);
  await bezNaruszen();
  await page.getByRole('button', { name: 'Wyłącz agenta' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent jest wyłączony');
});
