import { expect, otworzWidok, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true, rysujBryle: true });

test('zrzuty stopy bez warstw', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Stopa', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Odpowiedź' })).toContainText('gruntu z tablic');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath('1-start.png') });
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('main').getByRole('button', { name: /^Osiadanie/ }).click();
  await page.waitForTimeout(600);
  await page.locator('[data-rozdzial="osiadanie"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('2-osiadanie.png') });
  await page.getByRole('button', { name: 'Wpisz warstwy gruntu' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: info.outputPath('3-warstwy.png') });
  await otworzWidok(page, 'Wykresy');
  await page.waitForTimeout(600);
  await page.screenshot({ path: info.outputPath('4-wykresy.png') });
  throw new Error('koniec zrzutów');
});
