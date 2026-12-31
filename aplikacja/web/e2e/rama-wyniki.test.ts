import type { Page } from '@playwright/test';
import { policzUklad, ruchWezla, stanTeraz, ugieciePrzesla } from '@strzemie/uklady';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { naEkranie, rysunek } from './rysownik.ts';
import { expect, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const naMilimetry = (v: number): string => Math.abs(v).toFixed(1).replace('.', ',');

async function otworzKarte(page: Page, karta: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: karta, exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
}

async function wybierzPret(page: Page, nazwa: string): Promise<void> {
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('listitem').getByRole('button', { name: nazwa }).click();
}

test('pręt i węzeł ramy podają ruch w milimetrach, taki jak w silniku', async ({ page, isMobile }) => {
  await otworzKarte(page, 'Rama');
  await wybierzPret(page, 'Rygiel CD');

  const u = zbudujZaczatek('rama');
  const wynik = policzUklad(u);

  if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);

  const stan = stanTeraz(wynik);
  const rygiel = page.getByRole('region', { name: 'Rygiel CD' });

  await expect(rygiel.getByRole('button', { name: 'Ugięcie' })).toBeVisible();
  await expect(rygiel).toContainText(`${naMilimetry(ugieciePrzesla(wynik, stan, 'CD').mm)}\u202fmm w dół`);
  await page.keyboard.press('Escape');

  const [poziomo] = ruchWezla(stan, wynik.model.numerWezla.get('C')!).przesuniecie;
  const c = u.wezly.find((w) => w.id === 'C')!;
  const [x, y] = await naEkranie(page, c);

  await (isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await expect(page.getByRole('region', { name: 'Węzeł C' })).toContainText(`${naMilimetry(poziomo)}\u202fmm`);
});

test('tabela: kliknięty wiersz pokazuje pręt na rysunku, a wszystko trafia do arkusza jednym przyciskiem', async ({ page, context, browserName, isMobile }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);

  await otworzKarte(page, 'Rama');
  await page.getByRole('button', { name: 'Wykresy', exact: true }).click();
  await page.getByRole('button', { name: 'Tabela', exact: true }).click();

  const tabele = page.getByRole('region', { name: 'Tabele wyników' });

  await expect(tabele.getByRole('table')).toHaveCount(4);
  await page.getByRole('button', { name: 'Kopiuj', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Skopiowano' })).toBeVisible();

  if (browserName === 'chromium') {
    const tekst = await page.evaluate(() => navigator.clipboard.readText());

    expect(tekst.split('\n')[1]).toBe('pręt\tmiejsce\tx [m]\tN [kN]\tV [kN]\tM [kNm]');
  }

  await tabele.getByRole('row', { name: /^Rygiel CD C/ }).click();
  await expect(rysunek(page)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Rygiel CD' })).toBeVisible();
  await page.getByRole('button', { name: 'Wykresy', exact: true }).click();
  await expect(tabele.getByRole('table')).toHaveCount(4);
  expect(isMobile ? await page.evaluate(() => document.scrollingElement!.scrollWidth) : 0).toBeLessThanOrEqual(390);
});
