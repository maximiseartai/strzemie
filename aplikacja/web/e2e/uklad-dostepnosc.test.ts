/** Te same zasady dostępności co na ekranach belki, na każdym ekranie konstrukcji. */
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { rysunek } from './rysownik.ts';
import { expect, menuBelki, odpowiedz, test } from './zaplecze.ts';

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
  await expect(rysunek(page)).toBeVisible();
};

test('ekran startowy', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Co chcesz policzyć?' })).toBeVisible();
  await bezUwag(page);
  await menuBelki(page).click();
  await bezUwag(page);
});

test('pusta kartka i wybór płaszczyzny z ukosa', async ({ page }) => {
  await otworz(page, 'Narysuj sam');
  await bezUwag(page);
  await page.getByRole('button', { name: 'Z ukosa' }).click();
  await bezUwag(page);
});

test('gotowa rama, otwarte wiersze i zaznaczony pręt, węzeł i obciążenie', async ({ page }) => {
  await otworz(page, 'Rama');
  await bezUwag(page);
  for (const wiersz of ['Kształt', 'Pręty', 'Obciążenia']) {
    await page.getByRole('button', { name: new RegExp(`^${wiersz}.*\\d`) }).click();
    await bezUwag(page);
  }
  await page.getByRole('button', { name: /^Obciążenie, rygiel/ }).click();
  await bezUwag(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('button', { name: /^Rygiel CD/ }).click();
  await bezUwag(page);
  await page.keyboard.press('ControlOrMeta+a');
  await expect(page.getByRole('region', { name: /^Węzły/ })).toBeVisible();
  await bezUwag(page);
});

test('wykresy, prawy pasek i rygiel otwarty jak belka', async ({ page }) => {
  await otworz(page, 'Rama');
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Wykresy' }).click();
  await expect(page.getByRole('img', { name: /^Moment zginający/ })).toBeVisible();
  await bezUwag(page);
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: '3D' }).click();
  await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();
  await bezUwag(page);
  await page.getByRole('banner').getByRole('button', { name: 'Schowaj', exact: true }).click();
  await page.getByRole('button', { name: /^Otwórz rygiel/ }).click();
  await expect(odpowiedz(page)).toHaveText(/^Rygiel CD wytrzyma/);
  await bezUwag(page);
});

test('całą ramę da się obejrzeć i otworzyć z klawiatury', async ({ page }) => {
  await otworz(page, 'Rama');
  await page.keyboard.press('p');
  await page.getByRole('button', { name: /^Rygiel CD/ }).press('Enter');
  await expect(page.getByRole('region', { name: 'Rygiel CD' })).toBeVisible();
  await rysunek(page).focus();
  await page.keyboard.press('Enter');
  await expect(odpowiedz(page)).toHaveText(/^Rygiel CD wytrzyma/);
});
