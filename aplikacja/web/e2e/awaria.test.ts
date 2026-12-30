import { expect, odpowiedz, otworzWidok, test, wykres, zMenu } from './zaplecze.ts';

// Przerwane pobieranie i zatrzymany wyjątek przeglądarka i React same zapisują w konsoli.
test.use({ spodziewane: /./ });

test('awaria jednego widoku nie wymazuje programu', async ({ page }) => {
  let zablokowane = 0;
  await page.route(/\/assets\/proba-.*\.js/, (r) => { zablokowane++; return r.abort(); });
  await page.goto('/');
  await otworzWidok(page, 'Próba');
  await expect(page.getByText('Tego nie udało się narysować.')).toBeVisible();
  expect(zablokowane).toBeGreaterThan(0);
  await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma/);
  await otworzWidok(page, 'Wykresy');
  await expect(wykres(page, 'Moment zginający')).toBeVisible();
  await zMenu(page, 'Ile jeszcze uniesie');
  await expect(page.getByRole('heading', { name: /^Uniesie jeszcze/ })).toBeVisible();
});
