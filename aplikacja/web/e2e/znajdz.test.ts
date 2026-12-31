import { analizuj, type Projekt } from '@strzemie/silnik';
import { teksty } from './lista.ts';
import { STARTOWA, wytrzyma } from './silnik.ts';
import { expect, odpowiedz, otworzGrupe, przeciagnij, test, wpisz, zapisana, zMenu } from './zaplecze.ts';
import type { Page } from '@playwright/test';

const pole = (page: Page, nazwa: RegExp) => page.getByRole('main').getByRole('textbox', { name: nazwa });
const najlepsze = (page: Page) => page.getByRole('region', { name: 'Najlepsze belki' }).getByRole('button');
const granica = (page: Page) => page.getByRole('slider', { name: 'Nie wyższa niż' });
const wymiary = async (page: Page) => (await teksty(najlepsze(page))).map((t) => /(\d+)\s×\s(\d+)/.exec(t)!.slice(1).map(Number) as [number, number]);
/** „Wystarcza 2 304 769” jako liczba. */
const wystarcza = async (page: Page) => Number((await page.getByText(/^Wystarcza/).textContent())!.replaceAll(/\D/g, ''));

async function otworz(page: Page): Promise<void> {
  await page.getByRole('main').getByRole('button', { name: 'Znajdź belkę' }).click();
  await expect(najlepsze(page).first()).toBeVisible({ timeout: 20_000 });
}
const spelniaWszystko = (p: Projekt) => {
  const wynik = analizuj(p);
  expect(wynik.ok && wynik.analiza.sprawdzenia.filter((s) => s.status === 'przekroczone').map((s) => s.id)).toEqual([]);
};

test('od rozpiętości i obciążenia do gotowej belki, która spełnia wszystkie warunki silnika, a cofnięcie przywraca poprzednią', async ({ page, serwer }) => {
  await page.goto('/');
  await otworz(page);
  await wpisz(pole(page, /^Rozpiętość/), '7,2');
  await wpisz(pole(page, /^Stałe/), '14');
  await wpisz(pole(page, /^Zmienne/), '9');
  await expect(odpowiedz(page)).toHaveText(/^Najtańsza belka/);
  await expect(page.getByText('Obciążenia wyżej obejmują')).toHaveCount(0);
  // Bez czekania: kliknięcie zaraz po wpisaniu ma wziąć belkę dla tych liczb, a nie dla poprzednich.
  await page.getByRole('button', { name: 'Weź tę belkę' }).click();
  await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();

  const wzieta = await zapisana(page, serwer);
  expect(wzieta.belka.dlugosc).toBe(7.2);
  expect(wzieta.nazwa).toBe(STARTOWA.nazwa);
  expect(wzieta.obciazenia.map((o) => o.rodzaj === 'liniowe' && [o.dzialanie, o.q1, o.q2, o.x1, o.x2])).toEqual([['G', 14, 14, 0, 7.2], ['A', 9, 9, 0, 7.2]]);
  spelniaWszystko(wzieta);
  await expect(odpowiedz(page)).toHaveText(wytrzyma(wzieta));

  await page.getByRole('region', { name: 'Powiadomienia' }).getByRole('button', { name: 'Cofnij' }).click();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await expect.poll(async () => serwer.projekt()).toEqual(STARTOWA);
});

test('siła z bieżącej belki zostaje na swoim miejscu, a silnik sprawdza ją naprawdę', async ({ page, serwer }) => {
  await page.goto('/');
  await zMenu(page, 'Znajdź belkę');
  await expect(page.getByText('Algorytm liczy „Słup na belce” jak obciążenie równomierne, a silnik tam, gdzie stoi.')).toBeVisible();
  await expect(page.getByText(/^Silnik sprawdził \d+ bel/)).toBeVisible({ timeout: 20_000 });
  await najlepsze(page).nth(1).click();
  await expect(odpowiedz(page)).toHaveText(/^Wybrana belka/);
  const [, [b, h]] = await wymiary(page) as [[number, number], [number, number]];
  await page.getByRole('button', { name: 'Weź tę belkę' }).click();
  const wzieta = await zapisana(page, serwer);
  expect(wzieta.obciazenia).toEqual(STARTOWA.obciazenia);
  expect(wzieta.przekroj).toEqual({ ksztalt: 'prostokat', b, h });
  spelniaWszystko(wzieta);
});

test('ograniczenia przycinają chmurę bez nowego przeglądu, a lista się do nich stosuje', async ({ page }) => {
  await page.goto('/');
  await otworz(page);
  const policzone = await page.getByText(/policzył/).textContent();
  const przedtem = await wystarcza(page);
  const uchwyt = granica(page);
  const szerokosc = (await page.getByRole('slider', { name: 'Belka na wykresie' }).boundingBox())!.width;
  await uchwyt.scrollIntoViewIfNeeded();
  await przeciagnij(page, uchwyt, -szerokosc / 2, 0);
  const h = Number(await uchwyt.getAttribute('aria-valuenow'));
  expect(h).toBeLessThan(700);
  await expect(pole(page, /^Nie wyższa niż/)).toHaveValue(String(h));
  expect(await wystarcza(page)).toBeLessThan(przedtem);
  await wpisz(pole(page, /^Nie wyższa niż/), '450');
  await expect(uchwyt).toHaveAttribute('aria-valuenow', '450');
  await expect.poll(async () => Math.max(...(await wymiary(page)).map(([, w]) => w))).toBeLessThanOrEqual(450);
  expect(await page.getByText(/policzył/).textContent()).toBe(policzone);

  await page.getByRole('combobox', { name: 'Beton' }).click();
  await page.getByRole('option', { name: 'C30/37' }).click();
  await expect(najlepsze(page).filter({ hasNotText: 'C30/37' })).toHaveCount(0);
  await expect(najlepsze(page).first()).toBeVisible();

  await wpisz(pole(page, /^Nie wyższa niż/), '250');
  await expect(odpowiedz(page)).toHaveText('Żadna belka nie wystarcza');
  await page.getByRole('button', { name: 'Zdejmij ograniczenia' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Najtańsza belka/);
  expect(await wystarcza(page)).toBe(przedtem);
});

test('po chmurze chodzi się wskaźnikiem i strzałkami, a suwak rozpiętości zmienia ją na żywo', async ({ page, isMobile }) => {
  await page.goto('/');
  await otworz(page);
  const chmura = page.getByRole('slider', { name: 'Belka na wykresie' });
  const pierwsza = await chmura.getAttribute('aria-valuetext');
  await chmura.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(odpowiedz(page)).toHaveText(/^Wybrana belka/);
  await expect(chmura).not.toHaveAttribute('aria-valuetext', pierwsza!);
  const strzalka = await chmura.getAttribute('aria-valuetext');
  const [x, y] = await chmura.evaluate((e) => {
    // Pierwszy punkt widocznej chmury.
    const d = e.parentElement!.querySelectorAll('svg[role="img"] > path')[1]!.getAttribute('d')!;
    return d.slice(1).split(/[ h]/).slice(0, 2).map(Number) as [number, number];
  });
  if (isMobile) await chmura.tap({ position: { x, y } });
  else await chmura.click({ position: { x, y } });
  await expect(chmura).not.toHaveAttribute('aria-valuetext', strzalka!);

  const punkty = page.getByRole('main').locator('svg[role="img"] > path').nth(1);
  const suwak = page.getByRole('slider', { name: 'Rozpiętość, suwak' });
  await suwak.focus();
  for (let i = 0; i < 3; i++) {
    const przed = await punkty.getAttribute('d');
    await page.keyboard.press('ArrowRight');
    await expect(punkty).not.toHaveAttribute('d', przed!);
  }
  await expect(pole(page, /^Rozpiętość/)).toHaveValue('6,30');
});

test('ceny są przykładowe, dają się zmienić i zmieniają wybór', async ({ page }) => {
  await page.goto('/');
  await otworz(page);
  await expect(page.getByRole('main').locator('svg').getByText('Koszt w zł, ceny przykładowe')).toBeVisible();
  const koszt = () => page.getByRole('region', { name: 'Odpowiedź' }).getByText(/zł, .* stali$/).textContent();
  const przedtem = await koszt();
  await page.getByRole('button', { name: 'Ceny przykładowe' }).click();
  await wpisz(pole(page, /^Stal/), '20');
  await expect.poll(koszt).not.toBe(przedtem);
  await expect(page.getByRole('main').locator('svg').getByText('Koszt w zł', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ceny własne' })).toBeVisible();
  await page.getByRole('button', { name: 'Wróć do przykładowych' }).click();
  await expect.poll(koszt).toBe(przedtem);
});

test('o belce spoza zakresu mówi jednym zdaniem i szuka tego, co się da', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Kształt');
  await page.getByRole('main').getByRole('button', { name: 'Teowy', exact: true }).first().click();
  await zMenu(page, 'Znajdź belkę');
  await expect(page.getByText('Przegląd zna tylko prostokątną belkę na dwóch podporach, więc pomija przekrój teowy.')).toBeVisible();
  await expect(najlepsze(page).first()).toBeVisible({ timeout: 20_000 });
});

test.describe('bez serwera', () => {
  test.use({ spodziewane: /ERR_CONNECTION_REFUSED|Could not connect to the server|due to access control checks/ });

  test('przegląd i silnik działają, gdy serwer się zatrzyma', async ({ page, serwer }) => {
    await page.goto('/');
    await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await serwer.zatrzymaj();
    await otworz(page);
    await wpisz(pole(page, /^Rozpiętość/), '5');
    await expect.poll(async () => (await page.getByText(/policzył/).textContent())).not.toContain('2 527 189');
    await page.getByRole('button', { name: 'Weź tę belkę' }).click();
    await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma/);
  });
});
