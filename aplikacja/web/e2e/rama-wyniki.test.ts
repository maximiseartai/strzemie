import type { Page } from '@playwright/test';
import { policzUklad, ruchWezla, stanTeraz, ugieciePrzesla } from '@strzemie/uklady';
import { zbudujZaczatek } from '../src/uklad/zaczatki.ts';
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
