import type { Page } from '@playwright/test';
import { zbudujZaczatek } from '../src/uklad/zaczatki.ts';
import { zmienObciazenie } from '../src/uklad/model.ts';
import { dodajTemperature } from '../src/uklad/wymuszenia.ts';
import { jestObliczona, wynikRamy } from '../src/uklad/wynik.ts';
import { bezUwag } from './axe.ts';
import { rysunek } from './rysownik.ts';
import { expect, odpowiedz, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

async function otworzPret(page: Page, karta: string, pret: RegExp): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: karta, exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('listitem').getByRole('button', { name: pret }).click();
}

async function wpisz(page: Page, pole: string, wartosc: string): Promise<void> {
  await page.getByLabel(pole).fill(wartosc);
  await page.keyboard.press('Enter');
}

test('ogrzany rygiel ma swoje pole, liczbę na rysunku i ten sam moment co silnik', async ({ page }) => {
  await otworzPret(page, 'Rama', /^Rygiel CD/);
  await page.getByRole('button', { name: 'Temperatura', exact: true }).click();
  await wpisz(page, 'Cały cieplejszy o', '35');

  const { u, id } = dodajTemperature(zbudujZaczatek('rama'), ['CD']);
  const wynik = wynikRamy(zmienObciazenie(u, id, (o) => (o.rodzaj === 'temperatura' ? { ...o, rownomierna: 35 } : o)));

  if (!jestObliczona(wynik)) throw new Error('Rama się nie policzyła.');

  await expect(page.getByRole('region', { name: 'Temperatura, rygiel CD' })).toBeVisible();
  await expect(odpowiedz(page)).toContainText(wynik.naj.M.wartosc.toFixed(1).replace('.', ','));
  await expect(rysunek(page).or(page.locator('svg')).getByText('+35\u202f°C').first()).toBeVisible();
  await bezUwag(page);
});

test('w ramie z obwiednią temperatura dostaje własny schemat, a siła dodana zaraz potem na niego nie trafia', async ({ page, isMobile }) => {
  test.skip(isMobile, 'na telefonie lista schematów chowa się pod zaznaczonym prętem');
  await otworzPret(page, 'Rama z projektu', /^Rygiel DE/);
  await page.getByRole('button', { name: 'Temperatura', exact: true }).click();

  const schematy = page.getByRole('region', { name: 'Schematy' });

  await expect(schematy.getByRole('button', { name: /^TEMP1/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Siła', exact: true }).first().click();
  await expect(schematy.getByRole('button', { name: /^TEMP1/ })).toHaveAttribute('aria-pressed', 'false');
  await expect(schematy.getByRole('button', { name: /^EKSP1/ })).toHaveAttribute('aria-pressed', 'true');
});
