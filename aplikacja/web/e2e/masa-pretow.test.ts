import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { kazdy } from './lista.ts';
import { expect, odpowiedz, test, zMenu } from './zaplecze.ts';

const wybierz = async (page: Page, lista: string, opcja: string): Promise<void> => {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
};

const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);

const KROKI = ['stopnieMasy', 'macierzMas', 'macierzeUkladu', 'czestosciMasy', 'ksztaltPostaci', 'bladPodzialu'];

test('drgania z masą prętów: trzy postacie, dwa razy cięższe pręty i cena jednego elementu', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  await wybierz(page, 'Metoda', 'Drgania z masą prętów');
  await wybierz(page, 'Układ', 'Rama ze słupem i ryglem');
  await expect(odpowiedz(page)).toHaveText(/^ω1 = [\d,]+\srad\/s$/);
  await page.getByRole('button', { name: 'Zatrzymaj' }).click();

  for (const id of KROKI) await krok(page, id).locator('h3 button').click();

  await bezUwag(page, 'drgania z masą prętów, wszystkie kroki');

  const omega = async (): Promise<number> => Number((await odpowiedz(page).innerText()).replace(/^.*= /, '').replace(/\s*rad.*$/, '').replace(',', '.'));
  const lekka = await omega();
  await page.getByRole('button', { name: /^Masa prętów/ }).click();

  for (const pret of await kazdy(page.getByRole('region', { name: 'Masa prętów' }).getByRole('textbox'), 2)) {
    await pret.fill('120');
    await page.keyboard.press('Enter');
  }

  await expect.poll(async () => (await omega()) / lekka).toBeCloseTo(0.5, 2);

  await page.getByRole('button', { name: 'Postać 2' }).click();
  await expect(page.getByRole('group', { name: /^Postać 2 drgań konstrukcji/ })).toBeVisible();
  await expect(krok(page, 'bladPodzialu').getByRole('row')).toHaveCount(4);
});
