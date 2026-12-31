import { expect, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

test('w gotowej ramie zmieniasz rozpiętość i cofasz: pola zostają i pokazują, co było', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  const pola = page.getByRole('region', { name: 'Rysowanie' });
  const [rozpietosc, wiatr] = [pola.getByRole('textbox', { name: 'Rozpiętość, m' }), pola.getByRole('textbox', { name: /^Wiatr/ })];

  await rozpietosc.fill('8');
  await page.keyboard.press('Enter');
  await expect(rozpietosc).toHaveValue('8');

  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(rozpietosc).toHaveValue('6');
  await expect(wiatr).toBeVisible();

  await page.getByRole('button', { name: /^Ponów/ }).click();
  await expect(rozpietosc).toHaveValue('8');
});
