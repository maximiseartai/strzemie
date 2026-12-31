import type { Locator, Page } from '@playwright/test';

import { expect, odpowiedz, otworzWidok, test, wpisz } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const dane = (page: Page): Locator => page.getByRole('region', { name: 'Dane stopy' });

const wiersz = (page: Page, nazwa: string): Locator => dane(page).getByRole('button', { name: new RegExp(`^${nazwa}`) }).and(page.locator('[aria-keyshortcuts]'));

const pole = (page: Page, nazwa: RegExp): Locator => dane(page).getByRole('textbox', { name: nazwa }).first();

const wybierz = async (page: Page, nazwa: string, opcja: RegExp): Promise<void> => {
  await page.getByRole('combobox', { name: nazwa }).click();
  await page.getByRole('option', { name: opcja }).click();
};

const rozdzial = async (page: Page, nazwa: RegExp, id: string): Promise<Locator> => {
  await page.getByRole('main').getByRole('button', { name: nazwa }).click();

  return page.locator(`[data-rozdzial="${id}"]`);
};

async function profilZKarty(page: Page): Promise<void> {
  await wiersz(page, 'Grunt').click();
  await page.getByRole('button', { name: 'Warstwy', exact: true }).click();
  await dane(page).getByRole('button', { name: /^Piasek średni/ }).click();
  await wybierz(page, 'Rodzaj gruntu', /^Piasek drobny/);
  await wpisz(pole(page, /^Zagęszczenie ID/), '0,55');
  await dane(page).getByRole('button', { name: /^Glina piaszczysta/ }).click();
  await wpisz(pole(page, /^Plastyczność IL/), '0,35');
  await wybierz(page, 'Pochodzenie', /^B,/);
  await wpisz(pole(page, /^Od terenu/), '2,4');
  await page.getByRole('button', { name: 'Dodaj: Warstwa niżej' }).click();
  await wpisz(pole(page, /^Od terenu/), '4,2');
  await page.getByRole('checkbox', { name: 'Woda pod ciśnieniem' }).check();
  await wpisz(pole(page, /^Ustabilizowana na/), '2');
}

test('projekt z fundamentowania od karty tematu: wszystkie czternaście kroków', async ({ page, isMobile }) => {
  test.slow();
  await page.goto('/');
  await page.getByRole('button', { name: 'Stopa', exact: true }).click();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');

  await test.step('1 i 2: profil z wodą i parametry z cechy wiodącej', async () => {
    await profilZKarty(page);
    await otworzWidok(page, 'Obliczenia');

    const parametry = await rozdzial(page, /^Dane i materiały/, 'dane');
    const wiersze = parametry.getByRole('region', { name: 'Parametry gruntu' }).getByRole('row');

    await expect(wiersze.nth(1)).toHaveText(/0,55Piasek drobny, średnio zagęszczony17,29,430,70,068,085,0$/);
    await expect(wiersze.nth(2)).toHaveText(/0,35Glina piaszczysta, plastyczny/);
    await expect(parametry.getByRole('heading', { name: /^Glina piaszczysta od 2,4 m, plastyczny, IL = 0,35/ })).toBeVisible();
  });

  await test.step('4 do 6: głębokość z przemarzania, wymiary i sztywność', async () => {
    await wiersz(page, 'Kształt').click();
    await wybierz(page, 'Miejscowość', /^Poznań$/);

    const parametry = page.locator('[data-rozdzial="dane"]');

    await expect(parametry.getByRole('heading', { name: 'Głębokość posadowienia' })).toBeVisible();
    await expect(parametry.getByRole('heading', { name: 'Wysokość i sztywność' })).toBeVisible();
    await expect(parametry).not.toContainText('Nie podano miejscowości');
  });

  await test.step('3 i 7 do 11: obciążenia, mimośród, opór w podejściu 2* i przesuw', async () => {
    await expect(await rozdzial(page, /^Mimośród i naprężenia/, 'naprezenia')).toContainText('Mimośród');
    await expect(await rozdzial(page, /^Nośność gruntu/, 'grunt')).toContainText(/zestaw R2\. Podejście 2\*.*Opór obliczeniowy gruntu/s);
    await expect(await rozdzial(page, /^Przesuw i obrót/, 'przesuw')).toContainText('Opór na przesuw');
  });

  await test.step('12 i 13: fundament zastępczy na każdej warstwie i osiadanie', async () => {
    const warstwy = await rozdzial(page, /^Głębsze warstwy/, 'warstwy');

    await expect(warstwy.getByRole('region', { name: 'Zestawienie warstw' }).getByRole('row')).toHaveCount(3);
    await expect(warstwy.getByText('Mimośród na stropie warstwy').first()).toBeVisible();

    const osiadanie = await rozdzial(page, /^Osiadanie/, 'osiadanie');

    await expect(osiadanie.getByRole('region', { name: 'Warstewki' }).getByRole('row').last()).toHaveText(/^Razem\d+,\d\d$/);
  });

  await test.step('10: pętla kończy się stopą, która spełnia warunki wszystkich warstw', async () => {
    await otworzWidok(page, '3D');

    if (isMobile) await wiersz(page, 'Kształt').click();

    await page.getByRole('button', { name: 'Dobierz najmniejszą' }).click();
    await expect(page.getByRole('status').filter({ hasText: /^(?:Było|Mniejsza)/ })).toBeVisible({ timeout: 20_000 });
    await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
    await expect(page.getByRole('region', { name: 'Odpowiedź' })).not.toContainText('osiadania,');
  });

  await test.step('14: profil ze stopą, układ sił i naprężenia w głąb', async () => {
    await otworzWidok(page, 'Wykresy');
    await expect(page.getByRole('region', { name: 'Przekrój' }).locator('[data-sily-slupa]')).toContainText(/H = \d+,\d\s*kN/);

    const grunt = page.getByRole('region', { name: 'Grunt' });

    await expect(grunt.locator('[data-plaszczyzna]')).toHaveCount(2);
    await grunt.getByRole('button', { name: /^Osiadanie/ }).click();
    await expect(grunt.locator('[data-osiadanie]')).toContainText(/s = \d+,\d\s*mm/);
  });
});
