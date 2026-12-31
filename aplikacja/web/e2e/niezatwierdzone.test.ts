import type { Page } from '@playwright/test';
import { koduj } from '@strzemie/edycja/kod';
import { noweZadanie, zacznijZmieniac, zmienne } from '@strzemie/edycja/zadanie';
import { projektStartowy } from '@strzemie/silnik';
import type { Zadanie } from '@strzemie/zadania';
import { z } from 'zod';
import { naEkranie, naRysunku, rysunek } from './rysownik.ts';
import { expect, menuBelki, odpowiedz, test, zMenu } from './zaplecze.ts';

const zWezlami = z.object({ wezly: z.array(z.object({ x: z.number() })) });

function zadanieStudenta(tytul: string): Zadanie {
  const puste = noweZadanie({ ...projektStartowy(), nazwa: tytul }, 7);
  const zmieniane = zmienne(puste).pola.filter(({ nazwa }) => ['Rozpiętość AB', 'Użytkowe'].includes(nazwa));

  return { ...zmieniane.reduce(zacznijZmieniac, puste), student: {} };
}

const link = async (tytul: string): Promise<string> => `#zadanie=${await koduj(zadanieStudenta(tytul))}`;

const numer = (page: Page) => page.getByRole('textbox', { name: 'Numer na liście' });

const moment = (page: Page) => page.getByRole('list', { name: 'Twoje liczby' }).getByRole('textbox').first();

const belkaNumer = (page: Page, nr: number) => expect(page.getByRole('main').getByRole('heading', { level: 1, name: `Belka numer ${nr}` })).toBeVisible({ timeout: 20_000 });

async function ustawNumer(page: Page, nr: number): Promise<void> {
  await numer(page).fill(String(nr));
  await numer(page).press('Enter');
  await belkaNumer(page, nr);
}

async function wpisanaBezEntera(page: Page): Promise<void> {
  await page.goto(`/${await link('Zadanie z zajęć')}`);
  await expect(page.getByText('Wpisz swój numer z listy')).toBeVisible({ timeout: 20_000 });
  await ustawNumer(page, 7);
  await moment(page).pressSequentially('100');
}

async function wrocZListy(page: Page, tytul = 'Zadanie z zajęć'): Promise<void> {
  await expect(menuBelki(page)).toBeVisible();
  await zMenu(page, 'Zadanie dla studentów');
  await page.getByRole('button', { name: new RegExp(`^${tytul}.*Twój numer 7`) }).click();
}

const WYJSCIA = {
  'odświeżenie strony': async (page) => {
    await page.reload();
    await wrocZListy(page);

    return page;
  },
  'zamknięcie karty': async (page) => {
    const nowa = await page.context().newPage();
    await Promise.all([page.waitForEvent('close'), page.close({ runBeforeUnload: true })]);
    await nowa.goto('/');
    await wrocZListy(nowa);

    return nowa;
  },
  'Esc, które zamyka stronę z zadaniem': async (page) => {
    await page.keyboard.press('Escape');
    await expect(moment(page)).toHaveCount(0);
    await zMenu(page, 'Zadanie dla studentów');

    return page;
  },
  'pomyłka w numerze i powrót do swojego': async (page) => {
    await ustawNumer(page, 8);
    await expect(moment(page)).toHaveValue('');
    await numer(page).fill('7');
    await numer(page).press('Enter');

    return page;
  },
  'link do innego zadania w tym samym oknie': async (page) => {
    await page.evaluate((adres) => { location.hash = adres; }, await link('Drugie zadanie'));
    await expect(page.getByText('Wpisz swój numer z listy')).toBeVisible();
    await page.getByRole('button', { name: 'Zamknij zadanie' }).click();
    await page.getByRole('button', { name: /^Zadanie z zajęć.*Twój numer 7/ }).click();

    return page;
  },
} satisfies Record<string, (page: Page) => Promise<Page>>;

for (const [wyjscie, wyjdz] of Object.entries(WYJSCIA)) {
  test(`zadanie, ${wyjscie}: liczba bez Entera wraca przy swoim numerze`, async ({ page }) => {
    await wpisanaBezEntera(page);
    const okno = await wyjdz(page);
    await expect(numer(okno)).toHaveValue('7');
    await expect(moment(okno)).toHaveValue('100');
  });
}

const zapisDoBazyNieDochodziPrzyZamykaniu = (page: Page) => page.addInitScript(() => {
  window.addEventListener('pagehide', () => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('Strona już znika.', 'AbortError'); };
  }, { capture: true });
});

test('baza przeglądarki nie zdążyła przy zamykaniu strony: liczba i zadanie wracają z kopii', async ({ page }) => {
  await zapisDoBazyNieDochodziPrzyZamykaniu(page);
  await wpisanaBezEntera(page);
  await page.reload();
  await wrocZListy(page);
  await expect(moment(page)).toHaveValue('100');
  await page.getByRole('button', { name: 'Zamknij zadanie' }).click();
  await page.getByRole('button', { name: 'Nowe z tej belki' }).click();
  await page.getByRole('button', { name: /^Rozpiętość AB: / }).click();
  await page.keyboard.press('Escape');
  await page.reload();
  await zMenu(page, 'Zadanie dla studentów');
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('numer z listy wpisany bez Entera wraca po odświeżeniu', async ({ page }) => {
  await page.goto(`/${await link('Zadanie z zajęć')}`);
  await expect(page.getByText('Wpisz swój numer z listy')).toBeVisible({ timeout: 20_000 });
  await numer(page).pressSequentially('7');
  await page.reload();
  await wrocZListy(page);
  await expect(numer(page)).toHaveValue('7');
});

test('prowadzący: liczba osób wpisana bez Entera wraca po odświeżeniu', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Zadanie dla studentów');
  await page.getByRole('button', { name: /^Rozpiętość AB: / }).click();
  await page.keyboard.press('Escape');
  const klucz = page.getByRole('navigation', { name: 'Części zadania' }).getByRole('button', { name: /^Klucz/ });
  await klucz.click();
  await page.getByRole('textbox', { name: 'Ile osób' }).fill('12');
  await page.reload();
  await zMenu(page, 'Zadanie dla studentów');
  await page.getByRole('listitem').getByRole('button').first().click();
  await expect(klucz).toContainText('numery 1 do 12');
});

test.describe('na rysunku', () => {
  test.use({ pierwszyRaz: true });

  test('strop: wymiar przęsła wpisany bez Entera wraca po odświeżeniu', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Strop', exact: true }).click();
    await page.getByRole('group', { name: /^Rzut stropu/ }).getByText('7,00').click();
    await page.getByRole('textbox', { name: 'Przęsło, m' }).fill('6,5');
    await page.reload();
    await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Rzut', exact: true }).click();
    await expect(page.getByRole('slider', { name: 'Podciąg B, m' })).toHaveAttribute('aria-valuetext', /13,13/);
  });

  test('rama: wymiar wpisany bez Entera wraca po odświeżeniu', async ({ page, serwer }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Narysuj sam' }).click();
    await expect(rysunek(page)).toBeVisible();

    for (const [x, y] of [[0, 0], [0, 4], [6, 4], [6, 0]] as const) await page.mouse.click(...(await naEkranie(page, { x, y, z: 0 })));
    await page.keyboard.press('Escape');
    const [x, y] = await naEkranie(page, { x: 3, y: 0, z: 0 });
    await page.mouse.click(x, y + 60);
    await page.keyboard.type('8');
    await expect(page.getByRole('textbox', { name: 'Wymiar, m' })).toHaveValue('8');
    await page.reload();
    await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
    await expect.poll(async () => zWezlami.parse(await serwer.projekt()).wezly.map((w) => w.x)).toEqual([0, 0, 8, 8]);
  });

  test('ściana: wymiary wpisane bez Entera wracają po odświeżeniu', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Narysuj sam', exact: true }).click();
    await page.getByRole('button', { name: 'Ściana', exact: true }).click();
    await expect(odpowiedz(page)).toHaveText('Narysuj ścianę');
    const sciana = page.getByRole('group', { name: /^Rysunek ściany/ });
    await page.mouse.click(...(await naRysunku(sciana, { x: 0, y: 0, z: 0 })));
    await page.keyboard.type('6 3');
    await expect(page.getByRole('textbox', { name: /^Wymiary/ })).toHaveValue('6 3');
    await page.reload();
    await expect(odpowiedz(page)).toHaveText('Dodaj podpory');
  });
});
