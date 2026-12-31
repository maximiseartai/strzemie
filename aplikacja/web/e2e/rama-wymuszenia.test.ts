import type { Page } from '@playwright/test';
import { zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { zmienObciazenie } from '@strzemie/edycja/uklad';
import { dodajOsiadanie } from '@strzemie/edycja/osiadanie';
import { dodajTemperature } from '@strzemie/edycja/wymuszenia';
import { jestObliczona, wynikRamy } from '../src/uklad/wynik.ts';
import { bezUwag } from './axe.ts';
import { naEkranie, rysunek } from './rysownik.ts';
import { expect, odpowiedz, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

async function otworzKarte(page: Page, karta: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: karta, exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
}

async function wybierzWezel(page: Page, isMobile: boolean, zaczatek: IdZaczatku, id: string): Promise<void> {
  const [x, y] = await naEkranie(page, zbudujZaczatek(zaczatek).wezly.find((w) => w.id === id)!);

  await (isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await expect(page.getByRole('region', { name: `Węzeł ${id}` })).toBeVisible();
}

async function otworzPret(page: Page, karta: string, pret: RegExp): Promise<void> {
  await otworzKarte(page, karta);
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

test('podpora osiada o wpisane milimetry i obraca się, a moment jest taki jak w silniku', async ({ page, isMobile }) => {
  await otworzKarte(page, 'Rama');
  await wybierzWezel(page, isMobile, 'rama', 'B');
  await page.getByRole('button', { name: 'Osiadanie', exact: true }).click();
  await wpisz(page, 'W dół', '25');
  await wpisz(page, 'Obrót z zegarem', '3');

  const { u, id } = dodajOsiadanie(zbudujZaczatek('rama'), 'B');
  const wynik = wynikRamy(zmienObciazenie(u, id, (o) => (o.rodzaj === 'osiadanie' ? { ...o, ruch: { y: -25, wokolZ: -3 } } : o)));

  if (!jestObliczona(wynik)) throw new Error('Rama się nie policzyła.');

  await expect(page.getByRole('region', { name: 'Osiadanie, węzeł B' })).toBeVisible();
  await expect(odpowiedz(page)).toContainText(wynik.naj.M.wartosc.toFixed(1).replace('.', ','));

  for (const tekst of ['25\u202fmm', '3\u202fmrad']) await expect(page.locator('svg').getByText(tekst).first()).toBeVisible();

  await bezUwag(page);
});

test('w ramie z obwiednią osiadanie dostaje własny schemat, a siła dodana przy węźle jest od razu widoczna', async ({ page, isMobile }) => {
  test.skip(isMobile, 'na telefonie lista schematów chowa się pod zaznaczonym węzłem');
  await otworzKarte(page, 'Rama z projektu');
  await wybierzWezel(page, isMobile, 'projekt', 'B');
  await page.getByRole('button', { name: 'Osiadanie', exact: true }).click();

  const schematy = page.getByRole('region', { name: 'Schematy' });

  await expect(schematy.getByRole('button', { name: /Osiadanie podpór/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Obwiednia', exact: true }).click();
  await wybierzWezel(page, isMobile, 'projekt', 'G');
  await page.getByRole('region', { name: 'Węzeł G' }).getByRole('button', { name: 'Siła', exact: true }).click();
  await expect(schematy.getByRole('button', { name: /^EKSP1/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('svg').getByText('10\u202fkN', { exact: true })).toBeVisible();
});
