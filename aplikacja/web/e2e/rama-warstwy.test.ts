import type { Page } from '@playwright/test';
import { ciezarWarstwy, ZAWARTOSC_STROPU, type GotowyStrop } from '@strzemie/silnik';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { rysunek } from './rysownik.ts';
import { pl } from './silnik.ts';
import { expect, test, wpisz } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const PASMO_M = 5;

const stale = (g: GotowyStrop): number => ZAWARTOSC_STROPU[g].warstwy.reduce((s, w) => s + ciezarWarstwy(w), 0);

async function stropNaRyglu(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('listitem').getByRole('button', { name: 'Rygiel CD' }).click();
  await page.getByRole('region', { name: 'Rygiel CD' }).getByRole('button', { name: 'Dodaj: Strop' }).click();
}

test('dach na ryglu ramy: gotowe warstwy, suma w kN/m² razy pasmo, zmiana warstwy i pasma od razu w kN/m', async ({ page }) => {
  await stropNaRyglu(page);

  const dach = page.getByRole('region', { name: 'Dach' });

  await expect(dach).toContainText(`${pl(stale('dach'), 2)}\u202fkN/m²`);
  await expect(dach).toContainText(`${pl(PASMO_M * stale('dach'), 1)}\u202fkN/m`);
  await dach.getByRole('group', { name: 'Gotowy strop' }).getByRole('button', { name: 'Mieszkanie' }).click();
  await expect(dach).toContainText(`${pl(PASMO_M * stale('mieszkanie'), 1)}\u202fkN/m`);
  await dach.getByRole('button', { name: /^Warstwy/ }).click();
  await wpisz(dach.getByRole('textbox', { name: 'Jastrych, grubość, mm' }), '100');
  await expect(dach).toContainText(`${pl(PASMO_M * (stale('mieszkanie') + 0.05 * 21), 1)}\u202fkN/m`);
  await bezUwag(page, 'warstwy na ryglu');
  expect(await bledyOdstepow(page)).toEqual([]);
  await dach.getByRole('button', { name: 'Usuń strop' }).click();
  await expect(dach).toHaveCount(0);
});
