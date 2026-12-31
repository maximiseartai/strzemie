import { bezUwag } from './axe.ts';
import { rysunek } from './rysownik.ts';
import { expect, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

test('pręt kratownicy otwiera się w „Dowolnym przekroju” ze swoją siłą, a powrót prowadzi do kratownicy', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Kratownica', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('listitem').getByRole('button', { name: /^Pręt JK/ }).click();
  await page.getByRole('button', { name: 'Naprężenia', exact: true }).click();

  const naprezenie = (120 * 1000) / (100 ** 2 - 88 ** 2);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Naprężenie do ${naprezenie.toFixed(2).replace('.', ',')} MPa`);
  await expect(page.getByRole('status').first()).toContainText('czyli 23% wytrzymałości');
  await expect(page.getByLabel('Od węzła J')).toBeVisible();
  await expect(page.getByText('To same naprężenia, bez wyboczenia i zwichrzenia.')).toBeVisible();
  await expect(page.getByLabel('Siła rozciągająca')).toHaveValue('-120');
  await bezUwag(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Pręt JK' })).toBeVisible();
});

test('własny materiał: naprężenie widać od razu, a ocenę po wpisaniu wytrzymałości, i miejsce da się zmienić', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('listitem').getByRole('button', { name: /^Rygiel CD/ }).click();

  const rygiel = page.getByRole('region', { name: 'Rygiel CD' });

  await expect(rygiel.getByRole('button', { name: 'Naprężenia', exact: true })).toHaveCount(0);
  await rygiel.getByRole('button', { name: /^Materiał/ }).click();
  await rygiel.getByLabel('Moduł E').fill('11');
  await page.keyboard.press('Enter');
  await rygiel.getByRole('button', { name: 'Naprężenia', exact: true }).click();

  const naglowek = page.getByRole('heading', { level: 1 });

  await expect(naglowek).toHaveText(/^Naprężenie do \d+,\d+ MPa$/);
  await expect(page.getByText('Tu naprężenie jest w tym pręcie największe.')).toBeVisible();
  await page.getByLabel('Od węzła C').fill('1');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Największe naprężenie' }).click();
  await expect(page.getByText('Tu naprężenie jest w tym pręcie największe.')).toBeVisible();
  await page.getByLabel('Wytrzymałość f').fill('24');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').first()).toContainText(/czyli \d+% wytrzymałości/);
  await bezUwag(page);
  await page.getByLabel('Wytrzymałość f').fill('0,5');
  await page.keyboard.press('Enter');
  await expect(naglowek).toHaveText('Nie wytrzyma');
});
