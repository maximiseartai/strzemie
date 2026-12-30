/** Te same zasady dostępności co na pozostałych ekranach, na każdym widoku ściany i płyty. */
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, odpowiedz, otworzWidok, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

async function bezUwag(page: Page): Promise<void> {
  // Kontrast liczy się dopiero wtedy, gdy nic się nie przenika.
  await page.waitForTimeout(350);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect.soft(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} | ${n.any[0]?.message ?? v.help}`))).toEqual([]);
}
const otworz = async (page: Page, karta: string) => {
  await page.goto('/');
  await page.getByRole('button', { name: karta, exact: true }).click();
  await expect(odpowiedz(page)).toHaveText(/^(Jedna nitka|Płyta ugina)/);
};

test('ściana: droga siły, kratownica, zaznaczone okno i podpora, wiersze danych', async ({ page }) => {
  await otworz(page, 'Ściana');
  await bezUwag(page);
  for (const wiersz of ['Kształt', 'Materiały', 'Obciążenia', 'Podpory i otwory']) {
    await page.getByRole('button', { name: new RegExp(`^${wiersz}`) }).and(page.locator('[aria-keyshortcuts]')).last().click();
    await bezUwag(page);
  }
  await page.getByRole('button', { name: /^Okno/ }).click();
  await bezUwag(page);
  await page.getByRole('group', { name: /^Rysunek ściany/ }).focus();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Kratownica', exact: true }).click();
  await expect(odpowiedz(page)).toHaveText(/^Ściągi ważą/);
  await bezUwag(page);
});

test('płyta: ugięcie, momenty, pręty i szczyt pod siłą', async ({ page }) => {
  await otworz(page, 'Płyta');
  await bezUwag(page);
  for (const obraz of ['Momenty', 'Pręty']) {
    await page.getByRole('button', { name: obraz, exact: true }).click();
    await bezUwag(page);
  }
  await page.getByRole('button', { name: 'Siła', exact: true }).click();
  const r = (await page.getByRole('group', { name: /^Rysunek płyty/ }).boundingBox())!;
  await page.mouse.click(r.x + r.width * 0.6, r.y + r.height * 0.5);
  await expect(page.getByRole('region', { name: 'Szczyt pod siłą' })).toBeAttached();
  await bezUwag(page);
});

test('wykresy, obliczenia, prawy pasek i pusta kartka', async ({ page }) => {
  await otworz(page, 'Ściana');
  for (const widok of ['Wykresy', 'Obliczenia', '3D'] as const) {
    await otworzWidok(page, widok);
    await bezUwag(page);
  }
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
