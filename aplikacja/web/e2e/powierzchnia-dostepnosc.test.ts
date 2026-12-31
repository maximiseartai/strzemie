/** Te same zasady dostępności co na pozostałych ekranach, na każdym widoku ściany i płyty. */
import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { expect, odpowiedz, otworzWidok, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const otworz = async (page: Page, karta: string) => {
  await page.goto('/');
  await page.getByRole('button', { name: karta, exact: true }).click();
  await expect(odpowiedz(page)).toHaveText(/^(Jedna nitka|Płyta ugina)/);
};

const wiersz = (page: Page, nazwa: string) => page.getByRole('button', { name: new RegExp(`^${nazwa}`) }).and(page.locator('[aria-keyshortcuts]')).last();

test('ściana: droga siły, kształt i materiały', async ({ page }) => {
  await otworz(page, 'Ściana');
  await bezUwag(page);

  for (const nazwa of ['Kształt', 'Materiały']) {
    await wiersz(page, nazwa).click();
    await bezUwag(page, nazwa);
  }
});

test('ściana: obciążenia, podpory i zaznaczone okno', async ({ page }) => {
  await otworz(page, 'Ściana');

  for (const nazwa of ['Obciążenia', 'Podpory i otwory']) {
    await wiersz(page, nazwa).click();
    await bezUwag(page, nazwa);
  }

  await page.getByRole('button', { name: /^Okno/ }).click();
  await bezUwag(page, 'zaznaczone okno');
});

test('ściana: kratownica', async ({ page }) => {
  await otworz(page, 'Ściana');
  await page.getByRole('button', { name: 'Kratownica', exact: true }).click();
  await expect(odpowiedz(page)).toHaveText(/^Ściągi ważą/);
  await bezUwag(page);
});

test('płyta: ugięcie, momenty i pręty', async ({ page }) => {
  await otworz(page, 'Płyta');
  await bezUwag(page);

  for (const obraz of ['Momenty', 'Pręty']) {
    await page.getByRole('button', { name: obraz, exact: true }).click();
    await bezUwag(page);
  }
});

test('płyta: szczyt pod siłą', async ({ page }) => {
  await otworz(page, 'Płyta');
  await page.getByRole('button', { name: 'Pręty', exact: true }).click();
  await page.getByRole('button', { name: 'Siła', exact: true }).click();
  const r = (await page.getByRole('group', { name: /^Rysunek płyty/ }).boundingBox())!;
  await page.mouse.click(r.x + r.width * 0.6, r.y + r.height * 0.5);
  await expect(page.getByRole('region', { name: 'Szczyt pod siłą' })).toBeAttached();
  await bezUwag(page);
});

test('ściana: wykresy, obliczenia i powrót do 3D', async ({ page }) => {
  await otworz(page, 'Ściana');

  for (const widok of ['Wykresy', 'Obliczenia', '3D'] as const) {
    await otworzWidok(page, widok);
    await bezUwag(page);
  }
});

test('ściana: prawy pasek, a po nim pusta kartka', async ({ page }) => {
  await otworz(page, 'Ściana');
  await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();
  await page.getByText('Ściskanie betonu').click();
  await bezUwag(page);
  await page.goto('about:blank');
  await page.evaluate(() => undefined);
  await page.goto('/');
  await page.locator('header button[aria-haspopup="menu"]').first().click();
  await page.getByRole('menuitem', { name: 'Nowa konstrukcja' }).click();
  await page.getByRole('button', { name: 'Narysuj sam' }).click();
  await page.getByRole('button', { name: 'Ściana', exact: true }).click();
  await expect(odpowiedz(page)).toHaveText('Narysuj ścianę');
  await bezUwag(page);
});

test('okno da się zaznaczyć i przesunąć samą klawiaturą', async ({ page }) => {
  await otworz(page, 'Ściana');
  await page.keyboard.press('d');
  await page.getByRole('button', { name: /^Okno/ }).press('Enter');
  const pole = page.getByRole('region', { name: 'Okno' }).getByRole('textbox', { name: 'Od lewej, m' });
  await expect(pole).toHaveValue('2');
  await page.getByRole('group', { name: /^Rysunek ściany/ }).focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(pole).toHaveValue('1,4');
});
