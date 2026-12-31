import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { expect, odpowiedz, test, zMenu } from './zaplecze.ts';

const wybierz = async (page: Page, lista: string, opcja: string): Promise<void> => {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
};

async function wpisz(page: Page, pole: string, wartosc: string): Promise<void> {
  await page.getByRole('textbox', { name: pole }).fill(wartosc);
  await page.keyboard.press('Enter');
}

const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);

test('płyta kołowa: ugięcie i momenty ze wzorów, otwór i brzeg, który nic nie trzyma', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  await wybierz(page, 'Metoda', 'Płyta kołowa');
  await expect(odpowiedz(page)).toHaveText('Największe ugięcie 2,106 mm');
  await expect(page.getByRole('region', { name: 'Odpowiedź' })).toContainText('dochodzi do 14,4 kNm/m w środku');

  for (const id of ['sztywnoscPlyty', 'rozwiazaniePlyty', 'warunkiPlyty', 'silyPlyty', 'reakcjePlyty']) await krok(page, id).locator('h3 button').click();

  await bezUwag(page, 'płyta pełna, wszystkie kroki');

  await wybierz(page, 'Brzeg zewnętrzny', 'Utwierdzony');
  await expect(odpowiedz(page)).toHaveText('Największe ugięcie 0,486 mm');
  await expect(krok(page, 'silyPlyty').getByRole('row').last()).toContainText('−9');

  await page.getByRole('button', { name: 'Z otworem' }).click();
  await wpisz(page, 'Obciążenie na okręgu p, kN/m', '12');
  await wpisz(page, 'Promień tego okręgu c, m', '2');
  await expect(krok(page, 'warunkiPlyty').getByRole('table').getByRole('row')).toHaveCount(3);
  await bezUwag(page, 'płyta z otworem i obciążeniem na okręgu');

  await wybierz(page, 'Brzeg zewnętrzny', 'Swobodny');
  await expect(odpowiedz(page)).toHaveText('Płyta spadnie');
});
