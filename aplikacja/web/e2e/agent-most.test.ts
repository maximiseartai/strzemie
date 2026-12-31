import { existsSync, readFileSync, statSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Odpowiedz, Polecenie } from '@strzemie/narzedzia/okno';
import type { Projekt } from '@strzemie/silnik';
import { STARTOWA, wytrzyma, zSila } from './silnik.ts';
import { przykryte } from './przykryte.ts';
import { expect, menuBelki, odpowiedz, poKlatkach, poRuchu, test, ustawSile, zMenu, type Serwer } from './zaplecze.ts';

type Bez<T, K extends string> = T extends unknown ? Omit<T, K> : never;

type Migawka = Omit<Extract<Odpowiedz, { stan: 'migawka' }>, 'tresc'> & { tresc: Projekt };

async function wlacz(page: Page): Promise<void> {
  const podlaczone = page.waitForResponse(/\/api\/agent\/okna\/.+\/zdarzenia/);
  expect(await page.evaluate(async () => (await fetch('/api/agent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"wlaczony":true}' })).status)).toBe(200);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await podlaczone;
}

function zlecenia(serwer: Serwer) {
  const { token, adres } = JSON.parse(readFileSync(serwer.plikAgenta, 'utf8')) as { token: string; adres: string };

  const zlec = async (polecenie: Polecenie): Promise<Odpowiedz> => {
    const odp = await fetch(`${adres}/okno`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ kto: 'Próba', polecenie }) });
    expect(odp.status).toBe(200);

    return ((await odp.json()) as { odpowiedz: Odpowiedz }).odpowiedz;
  };

  const migawka = async (okno?: string): Promise<Migawka> => {
    const m = await zlec({ co: 'migawka', ...(okno && { okno }) });
    expect(m.stan).toBe('migawka');

    return m as Migawka;
  };

  const zapisz = (m: Migawka, zmiana: Partial<Projekt>, opis = 'wysokość 700 mm') => zlec({ co: 'zapisz', wersja: m.wersja, tresc: { ...m.tresc, ...zmiana }, opis });

  return { zlec, migawka, zapisz };
}

const wyzsza = (p: Projekt): Bez<Projekt, never> => ({ ...p, przekroj: { ...p.przekroj, h: 700 } });

test('dopóki nikt go nie włączy, agenta nie ma: ani adresu, ani pliku, ani jego kodu na stronie', async ({ page, serwer }) => {
  const pobrane: string[] = [];
  page.on('request', (r) => pobrane.push(r.url()));
  await page.goto('/');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));

  for (const adres of ['/mcp', '/okno']) expect((await fetch(`${serwer.adres}${adres}`, { method: 'POST' })).status).toBe(404);
  expect(existsSync(serwer.plikAgenta)).toBe(false);
  expect(pobrane.filter((u) => /polaczenie|\/okna/.test(u))).toEqual([]);
});

test('zmiana agenta od razu jest na ekranie, a cofa ją jeden krok', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  expect(statSync(serwer.plikAgenta).mode & 0o777).toBe(0o600);
  const { migawka, zapisz } = zlecenia(serwer);
  const m = await migawka();
  expect(m.tresc).toEqual(STARTOWA);
  const po = await zapisz(m, wyzsza(m.tresc));
  expect(po).toMatchObject({ stan: 'zrobiono' });
  await expect(odpowiedz(page)).toHaveText(wytrzyma({ ...STARTOWA, przekroj: { ...STARTOWA.przekroj, h: 700 } }));
  await expect(page.getByText('Agent: wysokość 700 mm')).toBeVisible();
  expect((await migawka()).tresc.agent).toMatchObject([{ kto: 'Próba', co: 'wysokość 700 mm' }]);
  await page.getByRole('banner').getByRole('button', { name: /^Cofnij/ }).click();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await expect(page.getByRole('banner').getByRole('button', { name: /^Cofnij/ })).toBeDisabled();
  expect((await migawka()).tresc.agent).toBeUndefined();
});

test('gdy człowiek zmienił belkę po odczycie, zmiana agenta niczego nie nadpisuje', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const { migawka, zapisz } = zlecenia(serwer);
  const stara = await migawka();
  await ustawSile(page, 12);
  const wynik = await zapisz(stara, wyzsza(stara.tresc));
  expect(wynik).toMatchObject({ stan: 'konflikt', zmieniono: 'użytkownik zmienił dokument' });
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
  expect((await zapisz(await migawka(), wyzsza(stara.tresc))).stan).toBe('zrobiono');
});

test('agent czeka na koniec gestu, a ruch człowieka zostaje jednym krokiem', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const { migawka, zapisz } = zlecenia(serwer);
  const przed = await migawka();
  const etykieta = page.getByRole('slider', { name: 'Słup na belce, położenie' });
  const r = await poRuchu(page, etykieta);
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 + 60, r.y + r.height / 2, { steps: 5 });
  const wRece = await migawka();
  expect(wRece.wersja).not.toBe(przed.wersja);
  expect((await zapisz(wRece, wyzsza(wRece.tresc))).stan).toBe('zajete');
  const czeka = zapisz(wRece, wyzsza(wRece.tresc));
  await poKlatkach(page, 18);
  await page.mouse.up();
  expect(['zrobiono', 'konflikt']).toContain((await czeka).stan);
  const cofnij = page.getByRole('banner').getByRole('button', { name: /^Cofnij/ });

  while (await cofnij.isEnabled()) await cofnij.click();
  expect((await migawka()).tresc).toEqual(STARTOWA);
});

test('dwa okna: polecenie idzie do okna ze swojej wersji, a bez wersji do ostatnio używanego', async ({ page, context, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const { migawka, zapisz, zlec } = zlecenia(serwer);
  const pierwsza = await migawka();
  const drugie = await context.newPage();
  await drugie.goto('/');
  await zMenu(drugie, 'Nowa belka');
  await expect.poll(async () => (await migawka()).inneOkna?.length).toBe(1);
  await expect.poll(async () => {
    await drugie.evaluate(() => window.dispatchEvent(new Event('focus')));

    return (await migawka()).wersja.split('.')[0];
  }).not.toBe(pierwsza.wersja.split('.')[0]);
  expect((await zapisz(await migawka(pierwsza.wersja.split('.')[0]), wyzsza(pierwsza.tresc))).stan).toBe('zrobiono');
  await expect(odpowiedz(page)).toHaveText(wytrzyma({ ...STARTOWA, przekroj: { ...STARTOWA.przekroj, h: 700 } }));
  await expect(odpowiedz(drugie)).toHaveText(wytrzyma(STARTOWA));
  await page.close();
  await expect.poll(async () => (await zlec({ co: 'cofnij', wersja: pierwsza.wersja })).stan).toBe('odmowa');
  await drugie.close();
  await expect.poll(async () => zlec({ co: 'migawka' })).toEqual({ stan: 'brakOkna', adres: serwer.adres });
});

test('czwarte okno odkłada najdawniej używane, a ono wraca, gdy człowiek do niego przejdzie', async ({ page, context, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const { migawka } = zlecenia(serwer);
  const pierwsze = (await migawka()).wersja.split('.')[0]!;

  for (let i = 1; i < 4; i++) {
    await (await context.newPage()).goto('/');
    await expect.poll(async () => (await migawka()).inneOkna?.length).toBe(Math.min(i, 2));
  }

  const otwarte = async () => {
    const m = await migawka();

    return [m.wersja.split('.')[0], ...(m.inneOkna ?? []).map((o) => o.okno)];
  };

  await expect.poll(otwarte).not.toContain(pierwsze);
  const przed = await otwarte();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(async () => (await otwarte()).filter((o) => !przed.includes(o)).length).toBe(1);
  expect(await otwarte()).toHaveLength(3);
});

test('odświeżenie w trakcie polecenia od razu kończy czekanie i niczego nie powtarza', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  await ustawSile(page, 12);
  await expect.poll(async () => (await serwer.lista()).length).toBe(1);
  const { migawka, zlec } = zlecenia(serwer);
  const m = await migawka();
  const { id } = (await serwer.lista())[0]!;
  const czeka = zlec({ co: 'usunZapisany', wersja: m.wersja, id });
  await expect(page.getByText(/^Agent chce usunąć/)).toBeVisible();
  const start = Date.now();
  await page.reload();
  expect(await czeka).toMatchObject({ stan: 'nieWiadomo', powod: expect.stringContaining('w trakcie') });
  expect(Date.now() - start).toBeLessThan(5000);
  await expect(page.getByText(/^Agent chce usunąć/)).toHaveCount(0);
  expect(await serwer.lista()).toHaveLength(1);
  await expect.poll(async () => (await zlec({ co: 'migawka' })).stan).toBe('migawka');
  expect((await migawka()).wersja.split('.')[0]).not.toBe(m.wersja.split('.')[0]);
  expect((await migawka()).tresc.nazwa).toBe(m.tresc.nazwa);
});

test('usunięcie projektu czeka na kliknięcie człowieka', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  await ustawSile(page, 12);
  await expect.poll(async () => (await serwer.lista()).length).toBe(1);
  const { migawka, zlec } = zlecenia(serwer);
  const usun = async () => zlec({ co: 'usunZapisany', wersja: (await migawka()).wersja, id: (await serwer.lista())[0]!.id });
  const odmowione = usun();
  await expect(page.getByText(/^Agent chce usunąć/)).toBeVisible();
  await expect.poll(() => przykryte(page), 'powiadomienie agenta niczego do naciśnięcia nie przykrywa').toEqual([]);
  const start = Date.now();
  await migawka();
  expect(Date.now() - start, 'odczyt nie czeka na odpowiedź człowieka').toBeLessThan(3000);
  await page.getByLabel('Zamknij powiadomienie').click();
  expect((await odmowione).stan).toBe('odmowa');
  expect(await serwer.lista()).toHaveLength(1);
  await expect(page.getByText(/^Agent chce usunąć/)).toHaveCount(0);
  const zgoda = usun();
  await page.getByRole('button', { name: 'Usuń', exact: true }).click();
  expect((await zgoda).stan).toBe('zrobiono');
  await expect.poll(async () => (await serwer.lista()).length).toBe(0);
});

test('pytanie agenta znika po czasie, choć okno jest w tle i powiadomienia stoją', async ({ page, serwer }) => {
  await page.clock.install();
  await page.goto('/');
  await wlacz(page);
  await ustawSile(page, 12);
  await page.clock.runFor(3000);
  await expect.poll(async () => (await serwer.lista()).length).toBe(1);
  const { migawka, zlec } = zlecenia(serwer);
  const [projekt] = await serwer.lista();
  const czeka = zlec({ co: 'usunZapisany', wersja: (await migawka()).wersja, id: projekt?.id ?? '' });
  await expect(page.getByText(/^Agent chce usunąć/)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.clock.runFor(45_000);
  await expect(page.getByText(/^Agent chce usunąć/)).toHaveCount(0);
  expect(await czeka).toMatchObject({ stan: 'odmowa', powod: expect.stringContaining('Nic nie zrobiono') });
  expect(await serwer.lista()).toHaveLength(1);
});

test('nowy dokument od agenta zapisuje się sam, a do poprzedniego jest powrót', async ({ page, serwer }) => {
  await page.goto('/');
  await wlacz(page);
  const { migawka, zlec } = zlecenia(serwer);
  const m = await migawka();
  expect((await zlec({ co: 'otworz', wersja: m.wersja, tresc: { ...m.tresc, nazwa: 'Podciąg od agenta' }, opis: 'nowa belka' })).stan).toBe('zrobiono');
  await expect(menuBelki(page)).toHaveText('Podciąg od agenta');
  await expect.poll(async () => (await serwer.lista()).map((w) => w.nazwa)).toEqual(['Podciąg od agenta']);
  await page.getByRole('button', { name: 'Wróć do tamtej' }).click();
  await expect(menuBelki(page)).toHaveText(STARTOWA.nazwa);
});

test.describe('program się zamyka', () => {
  test.use({ spodziewane: /ERR_CONNECTION_REFUSED/ });

  test('otwarte okno nie wstrzymuje zamknięcia programu, a plik traci adres', async ({ page, serwer }) => {
    await page.goto('/');
    await wlacz(page);
    const start = Date.now();
    await serwer.zakonczLagodnie();
    expect(Date.now() - start).toBeLessThan(4000);
    expect(JSON.parse(readFileSync(serwer.plikAgenta, 'utf8'))).toMatchObject({ adres: null });
  });
});
