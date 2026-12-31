import type { Page } from '@playwright/test';
import { ile } from './lista.ts';
import { kartki, pozaKartka } from './papier.ts';
import { expect, odpowiedz, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const NAJWIECEJ_KLIKNIEC = 5;

const W_OKNIE_SYSTEMU = 2;

const A3 = { szerokosc: 420, wysokosc: 297 };

declare global {
  interface Window {
    klikniecia: number;
    wydruki: number;
  }
}

const okno = (page: Page) => page.getByRole('dialog', { name: 'Rysunki zbrojenia' });

async function liczKlikniecia(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.assign(window, { klikniecia: 0, wydruki: 0, print: () => { window.wydruki++; } });
    window.addEventListener('click', (e) => { if (e.isTrusted) window.klikniecia++; }, true);
  });
}

test('od gotowego stropu do kompletu rysunków w jednym PDF jest najwyżej pięć kliknięć', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1366, height: 690 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await expect(odpowiedz(page)).toBeVisible();
  await liczKlikniecia(page);

  await page.getByRole('banner').getByRole('button', { name: 'Drukuj' }).click();
  await page.getByRole('menuitem', { name: 'Rysunki zbrojenia' }).click();
  await okno(page).getByRole('button', { name: 'Drukuj' }).click();
  await expect.poll(() => page.evaluate(() => window.wydruki)).toBe(1);
  expect(await page.evaluate(() => window.klikniecia) + W_OKNIE_SYSTEMU).toBeLessThanOrEqual(NAJWIECEJ_KLIKNIEC);

  const [tytul, drukuj] = await Promise.all([okno(page).getByRole('heading', { name: 'Rysunki zbrojenia', exact: true }), okno(page).getByRole('button', { name: 'Drukuj' })].map((q) => q.boundingBox()));
  const srodek = (q: typeof tytul): number => (q ? q.y + q.height / 2 : Number.NaN);
  expect(Math.abs(srodek(tytul) - srodek(drukuj)), 'pasek w jednym wierszu').toBeLessThan(6);

  const arkusze = okno(page).getByRole('article');
  const ileArkuszy = await ile(arkusze, 6);
  await expect(arkusze.getByRole('table', { name: 'Tabliczka rysunkowa' })).toHaveCount(ileArkuszy);
  await expect(arkusze.last()).toContainText(`${ileArkuszy} z ${ileArkuszy}`);
  await expect(okno(page).getByRole('table', { name: 'Zbiorczy wykaz stali' }).getByRole('row', { name: /Żebro/ })).toContainText('5');
  expect(await pozaKartka(arkusze)).toEqual([]);
  expect(await kartki(page)).toEqual(Array.from({ length: ileArkuszy }, () => A3));

  await okno(page).getByRole('button', { name: 'A4', exact: true }).click();
  expect(await pozaKartka(okno(page).getByRole('article'))).toEqual([]);

  const [plik] = await Promise.all([page.waitForEvent('download'), okno(page).getByRole('button', { name: 'DXF, pobierz plik' }).click()]);
  expect(plik.suggestedFilename()).toBe('Strop hali, rysunki zbrojenia.zip');
});
