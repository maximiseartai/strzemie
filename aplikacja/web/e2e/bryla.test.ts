import { zajetaCzescObrazu } from './obraz.ts';
import { expect, odpowiedz, otworzWidok, piksele, poKlatkach, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true, rysujBryle: true });

const NAJMNIEJSZA_CZESC_OBRAZU = 0.02;

for (const karta of ['Belka', 'Słup', 'Stopa', 'Ściana', 'Płyta', 'Rama', 'Strop']) {
  test(`${karta}: karta graficzna rysuje bryłę bez błędu i widać ją na obrazie`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('main').getByRole('button', { name: karta, exact: true }).click();
    await expect(odpowiedz(page)).toBeVisible();

    if (karta === 'Strop') await otworzWidok(page, '3D');
    const plotno = page.locator('canvas').first();
    await expect(plotno).toBeVisible();
    await poKlatkach(page, 5);

    await expect.poll(async () => zajetaCzescObrazu(page, await piksele(plotno))).toBeGreaterThan(NAJMNIEJSZA_CZESC_OBRAZU);
  });
}
