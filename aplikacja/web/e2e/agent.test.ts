import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import type { Page } from '@playwright/test';
import { zJson, type PolaJson } from '@strzemie/edycja/json';
import { zTeczka } from '@strzemie/strop';
import { odczytajWynik, odKlienta, type Nazwa, type Wynik } from '../../../pakiety/narzedzia/testy/wyniki.ts';
import { bezUwag } from './axe.ts';
import { teksty } from './lista.ts';
import { zajetaCzescObrazu } from './obraz.ts';
import { doDruku, expect, menuBelki, nacisnij, odpowiedz, otworzGrupe, pozycjaMenu, test, wpisz, zMenu, type Serwer } from './zaplecze.ts';

const AGENT = resolve(import.meta.dirname, '../../serwer/dist/agent.mjs');

async function wlacz(page: Page): Promise<void> {
  await zMenu(page, 'Agent');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent jest wyłączony');
  await page.getByRole('button', { name: 'Włącz agenta' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent jest włączony i czeka na połączenie');
}

async function klient(serwer: Serwer) {
  const k = new Client({ name: 'claude-code', version: '1' }, { versionNegotiation: { mode: 'auto' } });
  await k.connect(new StdioClientTransport({ command: process.execPath, args: [AGENT, resolve(serwer.plikAgenta, '..')], stderr: 'ignore' }));

  const wywolaj = async (name: Nazwa, args: PolaJson) => odKlienta(zJson.parse(await k.callTool({ name, arguments: args })));

  const wolajZObrazem = async <N extends Nazwa>(name: N, args: PolaJson = {}): Promise<{ wynik: Wynik<N>; obraz: string | undefined }> => {
    const { isError, content, structuredContent } = await wywolaj(name, args);
    expect(isError, content[0]?.text).toBe(false);

    return { wynik: odczytajWynik(name, structuredContent), obraz: content.find((c) => c.data !== undefined)?.data };
  };

  const wolaj = async <N extends Nazwa>(name: N, args: PolaJson = {}): Promise<Wynik<N>> => (await wolajZObrazem(name, args)).wynik;

  const odmowa = async (name: Nazwa, args: PolaJson = {}): Promise<string> => {
    const { isError, content } = await wywolaj(name, args);

    return isError ? content[0]?.text ?? '' : `${name} nie odmówił`;
  };

  return { wolaj, wolajZObrazem, odmowa, zamknij: () => k.close() };
}

test('strona Agent mówi, kto połączył się ostatnio', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  await a.wolaj('stan');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ostatnio połączył się Claude Code');
  await a.zamknij();
});

test('agent zmienia belkę pod otwartym menu: naciśnięta pozycja zostaje pod palcem', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const { wersja } = await a.wolaj('stan');
  await page.addStyleTag({ content: ':root { --czas-lista: 0s !important; }' });
  await menuBelki(page).click();
  await expect(pozycjaMenu(page, 'Szybki algorytm')).toBeVisible();
  await nacisnij(page, pozycjaMenu(page, 'Szybki algorytm'));
  await a.wolaj('zmien', { wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 650 }] });
  await expect(page.getByText(/^Agent: wysokość przekroju/)).toBeVisible();
  await page.mouse.up();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.locator('[aria-current="page"]', { hasText: 'Szybki algorytm' })).toBeVisible();
  await a.zamknij();
});

async function stropOdAgenta(page: Page, serwer: Serwer) {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const stan = await a.wolaj('stan');
  const nowy = await a.wolaj('dokument', { wersja: stan.wersja, zrob: { co: 'nowy', rodzaj: 'strop', wymiary: { dlugosc: 20, szerokosc: 13 }, nazwa: 'Strop 20 na 13' } });
  await expect(menuBelki(page)).toHaveText('Strop 20 na 13');

  return { a, nowy };
}

test('od rozmowy do ekranu: agent tworzy strop, zmienia go i dobiera pręty', async ({ page, serwer }) => {
  const { a, nowy } = await stropOdAgenta(page, serwer);
  const po = await a.wolaj('zmien', { wersja: nowy.wersja, dzialania: [{ co: 'ustaw', gdzie: 'obciazenieZmienne', wartosc: 3 }] });
  const propozycja = await a.wolaj('dobierz', { czego: 'wymiary' });
  const dobrany = await a.wolaj('zmien', { wersja: po.wersja, dzialania: [{ co: 'przyjmij', propozycja: propozycja.propozycje[0]!.propozycja }] });
  expect(dobrany.po.spelnione).toBe(true);
  await expect(odpowiedz(page)).toHaveText('Cały strop spełnia warunki');
  await expect.poll(async () => zTeczka.safeParse(await serwer.projekt()).data?.elementy.find((e) => e.id === 'slup')).toHaveProperty('slup.zbrojenie');
  await a.zamknij();
});

test('notka stropu mówi, co zmienił agent', async ({ page, serwer }) => {
  const { a, nowy } = await stropOdAgenta(page, serwer);
  await a.wolaj('zmien', { wersja: nowy.wersja, dzialania: [{ co: 'ustaw', gdzie: 'obciazenieZmienne', wartosc: 3 }] });
  await a.wolaj('oddaj', { format: 'notka' });
  await expect(page.getByRole('region', { name: 'Podgląd opisu' }).getByText(/Z pomocą agenta AI \(Claude Code\).*obciążenie zmienne 5 → 3 kN\/m²/)).toBeVisible();
  await a.zamknij();
});

test('agent otwiera żebro stropu na ekranie, zmienia je i cofa', async ({ page, serwer }) => {
  const { a, nowy } = await stropOdAgenta(page, serwer);
  const ekran = await a.wolaj('ekran', { wersja: nowy.wersja, otworz: 'zebro' });
  expect(ekran.otwartyElement).toMatch(/^zebro/);
  const wOtwartym = await a.wolaj('zmien', { wersja: ekran.wersja, dzialania: [{ co: 'ustaw', element: 'zebro', gdzie: 'przekroj.h', wartosc: 550 }] });
  await expect(page.getByRole('button', { name: /^Kształt/ })).toContainText('550');
  expect((await a.wolaj('stan')).ekran.otwartyElement).toMatch(/^zebro/);
  await a.wolaj('zmien', { wersja: wOtwartym.wersja, dzialania: [{ co: 'cofnij' }] });
  await expect(page.getByRole('button', { name: /^Kształt/ })).not.toContainText('550');
  await a.zamknij();
});

test('śnieg na ramie dodany przez agenta jest w notce do druku', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const notka = page.getByRole('region', { name: 'Podgląd opisu' });
  const rama = await a.wolaj('dokument', { wersja: (await a.wolaj('stan')).wersja, zrob: { co: 'nowy', rodzaj: 'rama', nazwa: 'Hala' } });
  await a.wolaj('zmien', { wersja: rama.wersja, dzialania: [{ co: 'dodaj', rodzaj: 'klimat', dane: { miejscowosc: 'Kraków', hala: { dlugosc: 48, rozstaw: 6 } } }] });
  await a.wolaj('oddaj', { format: 'notka' });
  await expect(notka.getByText(/Z pomocą agenta AI \(Claude Code\).*dodano śnieg i wiatr/)).toBeVisible();
  await a.zamknij();
});

test('grubość płyty zmieniona przez agenta jest w notce do druku', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const notka = page.getByRole('region', { name: 'Podgląd opisu' });
  const plyta = await a.wolaj('dokument', { wersja: (await a.wolaj('stan')).wersja, zrob: { co: 'nowy', rodzaj: 'plyta', nazwa: 'Płyta' } });
  await a.wolaj('zmien', { wersja: plyta.wersja, dzialania: [{ co: 'ustaw', gdzie: 'grubosc', wartosc: 210 }] });
  await a.wolaj('oddaj', { format: 'notka' });
  await expect(notka.getByText(/Z pomocą agenta AI \(Claude Code\).*→ 210 mm/)).toBeVisible();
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
  await expect(odpowiedz(page)).toHaveText(`Rygiel CD wytrzyma, zapas ${Math.round(werdykt.zapas!.wartosc)}%`);
  await a.zamknij();
});

test('w otwartym ryglu Cofnij i Ponów przechodzą przez zmianę agenta i człowieka tam i z powrotem', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const rama = await a.wolaj('dokument', { wersja: (await a.wolaj('stan')).wersja, zrob: { co: 'nowy', rodzaj: 'rama' } });
  const { wersja } = await a.wolaj('ekran', { wersja: rama.wersja, otworz: 'CD' });
  const ksztalt = page.getByRole('button', { name: /^Kształt/ });
  await expect(ksztalt).toContainText('300 × 700');
  await a.wolaj('zmien', { wersja, dzialania: [{ co: 'ustaw', element: 'CD', gdzie: 'przekroj.b', wartosc: 350 }] });
  await expect(ksztalt).toContainText('350 × 700');
  await otworzGrupe(page, 'Kształt');
  await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }).first(), '620');
  await expect(ksztalt).toContainText('350 × 620');

  for (const [przycisk, wymiary] of [[/^Cofnij/, '350 × 700'], [/^Cofnij/, '300 × 700'], [/^Ponów/, '350 × 700'], [/^Ponów/, '350 × 620']] as const) {
    await page.getByRole('banner').getByRole('button', { name: przycisk }).click();
    await expect(ksztalt).toContainText(wymiary);
  }

  expect((await a.wolaj('stan')).ekran.otwartyElement).toMatch(/^CD/);
  await a.zamknij();
});

test('powiadomienie o zmianie agenta cofa ją przyciskiem, a po zmianie człowieka przycisk znika', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  const ksztalt = page.getByRole('button', { name: /^Kształt/ });
  const powiadomienia = page.getByRole('region', { name: 'Powiadomienia' });
  const cofnij = powiadomienia.getByRole('button', { name: 'Cofnij', exact: true });
  const naWysokosc = async (h: number) => a.wolaj('zmien', { wersja: (await a.wolaj('stan')).wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: h }] });
  await a.wolaj('ekran', { wersja: (await a.wolaj('stan')).wersja, strona: 'dokument', widok: '3d' });
  await expect(ksztalt).toContainText('300 × 500');
  await naWysokosc(640);
  await expect(ksztalt).toContainText('640');
  await cofnij.click();
  await expect(ksztalt).toContainText('300 × 500');
  await naWysokosc(660);
  await expect(cofnij).toBeVisible();
  await otworzGrupe(page, 'Kształt');
  await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }).first(), '700');
  await expect(cofnij).toHaveCount(0);
  await expect(ksztalt).toContainText('700');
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

test.describe('obraz dla agenta', () => {
  test.use({ rysujBryle: true });

  test('agent oddaje narysowaną bryłę, a nie puste tło', async ({ page, serwer }) => {
    await page.goto('/');
    await wlacz(page);
    const a = await klient(serwer);
    const { obraz = '' } = await a.wolajZObrazem('ekran', { wersja: (await a.wolaj('stan')).wersja, strona: 'dokument', widok: '3d', kolory: 'ugiecie', zrzut: true });
    expect(await zajetaCzescObrazu(page, obraz)).toBeGreaterThan(0.02);

    if (process.env.STRZEMIE_ZRZUTY) writeFileSync(`${process.env.STRZEMIE_ZRZUTY}/obraz-dla-agenta.png`, Buffer.from(obraz, 'base64'));
    await a.zamknij();
  });
});

test('wysokość belki zmieniona przez agenta trafia na wydruk', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const a = await klient(serwer);
  await a.wolaj('zmien', { wersja: (await a.wolaj('stan')).wersja, dzialania: [{ co: 'ustaw', gdzie: 'przekroj.h', wartosc: 650 }] });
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
    await bezUwag(page);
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
  await expect(page.locator('details pre')).toHaveText(/--transport http strzemie http:\/\/127\.0\.0\.1:\d+\/mcp --header "Authorization: Bearer \$\(/);
  const { token } = JSON.parse(readFileSync(serwer.plikAgenta, 'utf8')) as { token: string };
  expect(await page.content()).not.toContain(token);
  await page.getByRole('button', { name: 'Wymień token' }).click();
  await expect.poll(() => (JSON.parse(readFileSync(serwer.plikAgenta, 'utf8')) as { token: string }).token).not.toBe(token);
  await bezNaruszen();
  await page.getByRole('button', { name: 'Wyłącz agenta' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent jest wyłączony');
});

const OGLADANE = {
  'rama, rygiel i słup': [{ rodzaj: 'rama' }, { rodzaj: 'rama', otworz: 'CD' }, { rodzaj: 'rama', otworz: 'AC' }],
  'rama z projektu, słup i stopa': [{ rodzaj: 'rama_projektu' }, { rodzaj: 'slup' }, { rodzaj: 'stopa' }],
  'strop, żebro i słup': [{ rodzaj: 'strop' }, { rodzaj: 'strop', otworz: 'zebro' }, { rodzaj: 'strop', otworz: 'slup' }],
  'ściana i płyta': [{ rodzaj: 'sciana' }, { rodzaj: 'plyta' }],
} as const satisfies Record<string, readonly { rodzaj: string; otworz?: string }[]>;

const ZASTRZEZENIE = /nie sprawdza|bez rys|przykładowe/;

for (const [nazwa, ogladane] of Object.entries(OGLADANE)) {
  test(`${nazwa}: zastrzeżenia, które widać przy odpowiedzi, dostaje też agent, a „spełnione” mówi dopiero, gdy wszystko sprawdzono`, async ({ page, serwer }) => {
    await page.goto('/');
    await wlacz(page);
    const a = await klient(serwer);
    let { wersja } = await a.wolaj('stan');

    for (const { rodzaj, ...co } of ogladane) {
      const element = 'otworz' in co ? co.otworz : undefined;
      ({ wersja } = await a.wolaj('dokument', { wersja, zrob: { co: 'nowy', rodzaj } }));

      if (element !== undefined) ({ wersja } = await a.wolaj('ekran', { wersja, otworz: element }));
      const { werdykt } = await a.wolaj('stan', element === undefined ? {} : { element });
      const odAgenta = [...werdykt.nieObejmuje, ...werdykt.doWyjasnienia].join(' ');
      const panel = page.getByRole('region', { name: 'Odpowiedź' });
      await expect(panel.getByRole('heading', { level: 1 })).not.toHaveText(/^(Liczę|Sprawdzam)/);

      if (rodzaj !== 'strop' || element !== undefined) await expect(panel.getByText(ZASTRZEZENIE).first(), `${rodzaj} ${element ?? ''}`).toBeVisible();
      const zdania = (await teksty(panel.locator('p'))).flatMap((t) => t.split(/(?<=\.)\s+/)).filter((z) => ZASTRZEZENIE.test(z));

      for (const zdanie of zdania) expect(odAgenta, `${rodzaj} ${element ?? ''}`).toContain(zdanie.replaceAll(/\s+/g, ' '));
      expect(werdykt.spelnione === true && werdykt.niesprawdzone.length + werdykt.niePoliczono.length > 0).toBe(false);
    }

    await a.zamknij();
  });
}
