import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pl, policz, sprawdzenie, STARTOWA } from './silnik.ts';
import { expect, odpowiedz, otworzGrupe, test, zMenu } from './zaplecze.ts';

const REPO = resolve(import.meta.dirname, '../../..');

test('mówi, że belkę potwierdza silnik, porównuje obie strony, prowadzi do szukania i pokazuje kod obu wersji', async ({ page, browserName }) => {
  await page.goto('/');
  await zMenu(page, 'Szybki algorytm');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Szybki algorytm szuka belki, a silnik ją potwierdza');
  const belka = policz(STARTOWA);
  const wiersz = (nazwa: string) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: nazwa, exact: true }) }).first();
  await expect(wiersz('Zginanie')).toContainText(`${pl(sprawdzenie(belka, 'zginanie').granica, 1)} kNm`);
  await expect(wiersz('Ścinanie')).toContainText(`${pl(sprawdzenie(belka, 'scinanie').granica, 1)} kN`);

  await page.getByRole('button', { name: /^Kod szybkiego algorytmu/ }).click();
  await expect(page.getByRole('region', { name: 'Kod szybkiego algorytmu', exact: true })).toContainText('export function policzSzybko(');
  if (browserName === 'chromium') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Kopiuj kod' }).click();
    await expect(page.getByRole('button', { name: 'Skopiowano' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await readFile(resolve(REPO, 'pakiety/uproszczony/src/szybki.ts'), 'utf8'));
  }

  await page.getByRole('button', { name: /^Test na/ }).click();
  await expect(page.getByRole('row', { name: /^Skręcanie.*nie spełnia/ })).toBeVisible();
  await page.getByRole('button', { name: /^Kod A, B i C/ }).click();
  await expect(page.getByRole('region', { name: 'Kod A', exact: true })).toContainText('export function oblicz(b)');
  await page.getByRole('button', { name: 'C: sam opis' }).click();
  await expect(page.getByRole('region', { name: 'Kod C', exact: true })).toContainText('export function obliczC(');

  await page.getByRole('button', { name: /^Przykłady/ }).click();
  const pobieranie = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Test, CSV' }).click();
  const pobrany = await pobieranie;
  expect(pobrany.suggestedFilename()).toBe('belki-testowy.csv');
  expect(await readFile(await pobrany.path(), 'utf8')).toBe(await readFile(resolve(REPO, 'aplikacja/web/src/algorytm/zbiory/testowy.csv'), 'utf8'));

  await page.getByRole('main').getByRole('button', { name: 'Znajdź belkę' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Najtańsza belka/, { timeout: 20_000 });
  await page.getByRole('button', { name: 'Szybki algorytm', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Szybki algorytm szuka/);
});

test('o belce, której algorytm nie zna, mówi jednym zdaniem', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Kształt');
  await page.getByRole('main').getByRole('button', { name: 'Dwuteowy', exact: true }).first().click();
  await zMenu(page, 'Szybki algorytm');
  await expect(page.getByText(/^Takiej belki algorytm nie zna\./)).toBeVisible();
});
