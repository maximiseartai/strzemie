import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { expect, test, zMenu } from './zaplecze.ts';

const wybierz = async (page: Page, lista: string, opcja: string): Promise<void> => {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
};

const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);

async function otworz(page: Page, metoda: string): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  await wybierz(page, 'Metoda', metoda);
  await wybierz(page, 'Układ', 'Rama ze słupem i ryglem');
}

test('metoda sił: wykres od obciążenia stoi pierwszy, jak w Poznaniu, a reakcje całego układu mają sprawdzenie', async ({ page }) => {
  await otworz(page, 'Metoda sił');
  await page.getByRole('group', { name: 'Układy podstawowe' }).getByRole('button').first().click();
  await expect(krok(page, 'stany')).toContainText('Wykresy od obciążenia i od X = 1');
  await krok(page, 'reakcjeUkladu').locator('h3 button').click();
  await expect(krok(page, 'reakcjeUkladu').getByRole('group', { name: 'Sprawdzenie reakcji' })).toContainText('SPR.');
  await bezUwag(page, 'metoda sił z reakcjami całego układu');
});

test('drgania ramy niewyznaczalnej: siły bezwładności na rysunku i wykresy od sił 1 z metody sił', async ({ page }) => {
  await otworz(page, 'Drgania z masami');
  await page.getByRole('button', { name: 'Zatrzymaj' }).click();
  await krok(page, 'jedynkiMetodaSil').locator('h3 button').click();
  await expect(krok(page, 'stopnie').getByRole('group', { name: 'Siły bezwładności przyłożone w masach' })).toContainText('B₁(t)');
  await expect(krok(page, 'jedynkiMetodaSil')).toContainText('Zdjęte więzi: ');
  await bezUwag(page, 'drgania z wykresami od sił 1');
});
