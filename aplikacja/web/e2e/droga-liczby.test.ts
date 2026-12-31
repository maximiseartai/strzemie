import type { Locator, Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { dane, expect, odpowiedz, otworzWidok, test } from './zaplecze.ts';

const pasek = (page: Page): Locator => page.getByRole('region', { name: 'Skąd ta liczba' });

const zginanie = (page: Page): Locator => page.locator('[data-sprawdzenie="zginanie"]');

const wynikKroku = (page: Page, nr: number): Locator => zginanie(page).getByRole('listitem').nth(nr).getByRole('button', { name: /skąd ta liczba$/ });

async function otworzZginanie(page: Page): Promise<void> {
  await otworzWidok(page, 'Obliczenia');
  await zginanie(page).getByRole('button', { name: /^Zginanie/ }).click();
  await expect(wynikKroku(page, 0)).toBeVisible();
}

test('klik w M_Ed pokazuje, z czego jest: poziom niżej, powrót, bryła i pole do zmiany', async ({ page }) => {
  await page.goto('/');
  await otworzZginanie(page);
  await wynikKroku(page, 0).click();
  await expect(wynikKroku(page, 0)).toHaveAttribute('aria-pressed', 'true');
  await expect(pasek(page)).toContainText('Moment od obciążeń stałych, które go zwiększają');
  await expect(dane(page)).toHaveCount(0);
  await expect(zginanie(page).locator('[data-droga="wybrany"]')).toHaveCount(1);
  await expect(zginanie(page).locator('[data-droga="poza"]').first()).toBeVisible();
  await bezUwag(page, 'droga liczby w Obliczeniach');
  expect(await bledyOdstepow(page)).toEqual([]);

  await pasek(page).getByRole('button', { name: /^Moment od obciążeń stałych/ }).click();
  await expect(pasek(page).getByRole('button', { name: /„Ciężar własny”/ })).toBeVisible();

  await otworzWidok(page, '3D');
  await expect(pasek(page).getByRole('button', { name: /„Ciężar własny”/ })).toBeVisible();
  await bezUwag(page, 'droga liczby obok bryły');

  await page.keyboard.press('Escape');
  await expect(pasek(page).getByRole('button', { name: 'Wróć do danych' })).toBeVisible();
  await pasek(page).getByRole('button', { name: /^γ_Q|^γQ|zmień$/ }).first().click();
  await expect(pasek(page)).toHaveCount(0);
});

test('drugie kliknięcie i przycisk powrotu zamykają drogę, a dane wracają', async ({ page }) => {
  await page.goto('/');
  await otworzZginanie(page);

  for (const zamknij of [() => wynikKroku(page, 0).click(), () => pasek(page).getByRole('button', { name: 'Wróć do danych' }).click()]) {
    await wynikKroku(page, 0).click();
    await expect(pasek(page)).toBeVisible();
    await zamknij();
    await expect(pasek(page)).toHaveCount(0);
    await expect(dane(page)).toBeVisible();
  }

  await expect(zginanie(page).locator('[data-droga]')).toHaveCount(0);
});

test.describe('strop', () => {
  test.use({ pierwszyRaz: true });

  test('w podciągu stropu droga idzie przez żebro i płytę', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Strop', exact: true }).click();
    await otworzWidok(page, '3D');
    await page.getByRole('region', { name: 'Elementy stropu' }).getByRole('button', { name: /^Podciąg/ }).click();
    await expect(odpowiedz(page)).toHaveText(/^Podciąg/);
    await otworzZginanie(page);
    await wynikKroku(page, 0).click();

    for (const nazwa of [/^Moment od obciążeń stałych, które go zwiększają/, /^Moment od obciążenia „Żebro, stałe” w x = 2,25/, /^Żebro 1 oddaje stałe/, /^Z tego od obciążenia „Płyta stropu, stałe”/, /^Płyta stropu oddaje stałe/, /^Z tego od obciążenia „Ciężar płyty”/]) {
      await pasek(page).getByRole('list').getByRole('button', { name: nazwa }).click();
    }

    await expect(pasek(page)).toContainText('Płyta stropu, grubość');
    await expect(pasek(page)).toContainText('6 × 2,25\u202fm');
    await bezUwag(page, 'droga liczby w stropie');
  });
});
