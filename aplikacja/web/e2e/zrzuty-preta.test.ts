import { elementStaliPreta } from '@strzemie/edycja/belka-stalowa';
import { koduj } from '@strzemie/edycja/kod';
import { nazwaPoRoli, ustawProfil } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { wymagane } from '@strzemie/silnik/krotki';
import { doOpisu, expect, odpowiedz, otworzSzczegoly, poKlatkach, test } from './zaplecze.ts';

test.use({ rysujBryle: true });

const zelbetowa = zbudujZaczatek('rama');

const RAMA = ustawProfil(zelbetowa, new Set(zelbetowa.prety.map((p) => p.id)), 'HEB 240');

const RYGIEL = wymagane(RAMA.prety.find((p) => nazwaPoRoli(RAMA, p).startsWith('Rygiel')), 'rygiel');

test('zrzuty ekranu pręta stalowego', async ({ page }, info) => {
  expect(elementStaliPreta(RAMA, RYGIEL.id)).not.toBeNull();

  for (const [width, height] of [[1440, 900], [1280, 640]] as const) {
    const zapisz = (co: string) => page.screenshot({ path: info.outputPath(`${width}-${co}.png`) });
    await page.setViewportSize({ width, height });
    await page.goto(`/#konstrukcja=${await koduj(RAMA)}`);
    await page.reload();
    await expect(odpowiedz(page)).toBeVisible();
    await poKlatkach(page, 40);
    await zapisz('1-rama');
    await page.getByRole('button', { name: `Otwórz r${nazwaPoRoli(RAMA, RYGIEL).slice(1)}`, exact: true }).click();
    await expect(odpowiedz(page)).toHaveText(/^Rygiel/u);
    await poKlatkach(page, 40);
    await zapisz('2-obliczenia');
    await page.locator('[data-rozdzial]').getByRole('button', { name: /skąd ta liczba$/ }).first().click();
    await poKlatkach(page, 40);
    await zapisz('3-droga');
    await page.keyboard.press('Escape');
    await otworzSzczegoly(page, 'Norma');
    await poKlatkach(page, 40);
    await zapisz('4-norma');
    await doOpisu(page);
    await poKlatkach(page, 40);
    await zapisz('5-wydruk');
    await page.keyboard.press('Escape');
  }

  expect('zrzuty').toBe('zapisane');
});
