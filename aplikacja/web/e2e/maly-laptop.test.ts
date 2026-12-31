import type { Page } from '@playwright/test';

import { teksty } from './lista.ts';
import { coWidac } from './miesci-sie.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { expect, menuBelki, odpowiedz, otworzGrupe, test, ustoi, wpisz, wykres } from './zaplecze.ts';

const LAPTOP = { width: 1264, height: 607 } as const;

const POL_EKRANU = { width: 638, height: 614 } as const;

const OKNA = { 'laptop po pierwszym uruchomieniu': LAPTOP, 'pół ekranu laptopa': POL_EKRANU, 'najwęższy układ komputera': { width: 600, height: 614 } } as const;

const KARTY = ['Belka', 'Słup', 'Stopa', 'Strop', 'Ściana', 'Płyta', 'Rama z projektu', 'Kratownica', 'Rama w 3D'] as const;

const NAJMNIEJ_NA_RYSUNEK = 0.4;

const RYSUNEK = '[data-rysunek], [aria-label="Belka w trzech wymiarach"], [data-slup]';

test.use({ pierwszyRaz: true });

const stoi = (page: Page) => ustoi(page, () => page.evaluate(() => [...document.querySelectorAll('main h1, main svg text, main button')].map((e) => {
  const { x, y } = e.getBoundingClientRect();

  return `${Math.round(x)} ${Math.round(y)}`;
}).join()));

for (const karta of KARTY) {
  test(`${karta}: na małym laptopie i na pół ekranu widać odpowiedź i rysunek, a nic się nie ucina`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: karta, exact: true }).click();
    await expect(menuBelki(page)).toBeVisible();
    await expect(odpowiedz(page)).toBeVisible();
    await expect(page.locator(RYSUNEK).first()).toBeAttached();
    const zakladki = page.getByRole('navigation', { name: 'Widok' }).getByRole('button');

    for (const [nazwa, okno] of Object.entries(OKNA)) {
      await page.setViewportSize(okno);
      await stoi(page);
      const { bledy, odpowiedz: widacOdpowiedz, grupyPozaOknem, rysunek } = await coWidac(page);

      expect.soft([...bledy, ...await bledyOdstepow(page)], nazwa).toEqual([]);
      expect.soft(widacOdpowiedz, `${nazwa}: odpowiedź`).toBe(true);
      expect.soft(grupyPozaOknem, `${nazwa}: dane pod krawędzią`).toEqual([]);
      expect.soft(rysunek, `${nazwa}: część okna na rysunek`).toBeGreaterThan(NAJMNIEJ_NA_RYSUNEK);
    }

    for (const dokument of (await teksty(zakladki)).filter((t) => t !== '3D' && t !== 'Rzut')) {
      await zakladki.filter({ hasText: dokument }).click();
      await stoi(page);
      const { bledy, tabeleWBok } = await coWidac(page);

      expect.soft([...bledy, ...await bledyOdstepow(page)], `${dokument} na najwęższym oknie`).toEqual([]);
      expect.soft(tabeleWBok, `${dokument} na najwęższym oknie: tabela przewija się w bok`).toEqual([]);
    }
  });
}

test('ekran startowy mieści się cały na małym laptopie, razem z pytaniem i ostatnią kartą', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Co chcesz policzyć?' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Narysuj sam' })).toBeInViewport({ ratio: 1 });
  expect((await coWidac(page)).bledy).toEqual([]);
});

for (const karta of ['Rama z projektu', 'Rama w 3D']) {
  for (const [nazwa, okno] of Object.entries({ 'małego laptopa': LAPTOP, 'na pół ekranu': POL_EKRANU })) {
    test(`${karta}, wykresy ${nazwa}: liczby się nie zlewają, a pod momentem widać tytuł następnego wykresu`, async ({ page }) => {
      await page.setViewportSize(okno);
      await page.goto('/');
      await page.getByRole('button', { name: karta, exact: true }).click();
      await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Wykresy' }).click();
      await expect(page.getByText(/siła poprzeczna, kN$/i)).toBeInViewport({ ratio: 1 });
      await stoi(page);
      expect(await bledyOdstepow(page)).toEqual([]);
    });
  }
}

for (const [nazwa, okno] of Object.entries({ 'na małym laptopie': LAPTOP, 'na pół ekranu': POL_EKRANU })) {
  test(`belka ${nazwa}: kto zmienia obciążenie, widzi nową odpowiedź, choć dane przewinęły ją za krawędź`, async ({ page }) => {
    await page.setViewportSize(okno);
    await page.goto('/');
    await page.getByRole('button', { name: 'Belka', exact: true }).click();
    await otworzGrupe(page, 'Długość i podpory');
    await otworzGrupe(page, 'Obciążenia');
    const sila = page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' });
    await sila.scrollIntoViewIfNeeded();
    await page.locator('#lewy-pasek').getByRole('region', { name: 'Dane belki' }).evaluate(({ parentElement: pasek }) => pasek?.scrollTo({ top: pasek.scrollHeight }));
    const naGorze = page.locator('[data-odpowiedz-na-gorze]');
    await expect(naGorze).toHaveText(/^Wytrzyma/);
    await wpisz(sila, '200');
    await expect(naGorze).toHaveText(/^Nie /);
    await expect(sila).toBeInViewport();
  });
}

test('belka na małym laptopie: moment, siłę poprzeczną i ugięcie widać naraz', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Belka', exact: true }).click();
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Wykresy' }).click();

  for (const nazwa of ['Moment', 'Siła poprzeczna', 'Ugięcie']) {
    await expect(wykres(page, nazwa)).toBeInViewport({ ratio: 0.9 });
  }
});
