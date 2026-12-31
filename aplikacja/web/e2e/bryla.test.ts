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

    const zajete = async () => page.evaluate(async (obraz) => {
      const mapa = await createImageBitmap(await (await fetch(`data:image/png;base64,${obraz}`)).blob());
      const pedzel = new OffscreenCanvas(mapa.width, mapa.height).getContext('2d')!;
      pedzel.drawImage(mapa, 0, 0);
      const { data } = pedzel.getImageData(0, 0, mapa.width, mapa.height);
      const TLO = 245;
      let ciemniejsze = 0;

      for (let i = 0; i < data.length; i += 4) if (Math.min(data[i]!, data[i + 1]!, data[i + 2]!) < TLO) ciemniejsze++;

      return ciemniejsze / (mapa.width * mapa.height);
    }, await piksele(plotno));

    await expect.poll(zajete).toBeGreaterThan(NAJMNIEJSZA_CZESC_OBRAZU);
  });
}
