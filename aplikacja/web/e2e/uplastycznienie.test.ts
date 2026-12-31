import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { ile } from './lista.ts';
import { expect, test, zMenu } from './zaplecze.ts';

async function prostokatPodNaprezeniami(page: Page, szerokosc: string, wysokosc: string): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Dowolny przekrój');
  await page.getByRole('button', { name: 'Wyczyść' }).click();
  await page.getByRole('group', { name: 'Dołóż' }).getByRole('button', { name: 'Prostokąt', exact: true }).click();

  for (const wymiar of [szerokosc, wysokosc]) {
    await page.keyboard.type(wymiar);
    await page.keyboard.press('Enter');
  }

  await page.getByRole('group', { name: 'Na co patrzę' }).getByRole('button', { name: 'Naprężenia' }).click();
}

const krokStref = (page: Page) => page.locator('[data-krok-metody="strefySprezyste"]');

test('strefa sprężysta prostokąta maleje z momentem, a M₀ przechodzi do nośności granicznej belki', async ({ page }) => {
  await prostokatPodNaprezeniami(page, '100', '200');
  await page.getByRole('button', { name: 'Strefa sprężysta i moment graniczny' }).click();

  const panel = page.getByRole('region', { name: 'Moment graniczny' });
  const strefa = 20 * Math.sqrt(3 - 2 * 1.25);
  await expect(panel.getByRole('status')).toHaveText(`Sprężysta zostaje strefa o wysokości ${strefa.toFixed(2).replace('.', ',')} cm, czyli ${(5 * strefa).toFixed(1).replace('.', ',')}% wysokości przekroju.`);
  await bezUwag(page, 'strefa sprężysta przekroju');

  await panel.getByRole('slider').press('End');
  await expect(panel.getByRole('status')).toHaveText('Płynie cały przekrój. Większego momentu już nie przeniesie.');
  await panel.getByRole('textbox', { name: 'Moment zginający, kNm' }).fill('100');
  await page.keyboard.press('Enter');
  await expect(panel.getByRole('status')).toHaveText('Cały przekrój jest sprężysty. Pierwsze włókno popłynie przy 156,7 kNm.');

  await page.getByRole('button', { name: 'Wróć do belki (Esc)' }).click();
  await zMenu(page, 'Mechanika budowli');

  for (const [lista, opcja] of [['Metoda', 'Nośność graniczna'], ['Układ', 'Belka na trzech podporach']] as const) {
    await page.getByRole('combobox', { name: lista, exact: true }).click();
    await page.getByRole('option', { name: opcja, exact: true }).click();
  }

  await expect(krokStref(page)).toContainText('najpierw M₀ z „Dowolnego przekroju”');
  await page.getByRole('button', { name: /^Nośność przekroju/ }).click();
  await page.getByRole('button', { name: 'Weź z „Dowolnego przekroju”' }).click();
  await expect(page.getByRole('textbox', { name: 'Pręt AB, kNm' })).toHaveValue('235');
  await page.getByRole('button', { name: 'Znajdź najmniejszy' }).click();
  await krokStref(page).locator('h3 button').click();

  const wiersze = krokStref(page).getByRole('table').locator('tbody').getByRole('row');
  expect(await ile(wiersze, 2)).toBeGreaterThanOrEqual(2);
  await expect(krokStref(page).getByRole('img', { name: /^Strefy plastyczne: od / }).first()).toBeVisible();

  const ruch = page.getByRole('button', { name: 'Zatrzymaj' });
  await ruch.click();
  await bezUwag(page, 'strefy plastyczne wzdłuż belki');
});
