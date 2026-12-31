/** Te same zasady dostępności co na ekranach belki, na każdym ekranie konstrukcji. */
import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { naEkranie, rysunek } from './rysownik.ts';
import { expect, menuBelki, odpowiedz, test, ustoi } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const otworz = async (page: Page, karta: string) => {
  await page.goto('/');
  await page.getByRole('button', { name: karta, exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
};

test('ekran startowy', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Co chcesz policzyć?' })).toBeVisible();
  await bezUwag(page);
  await menuBelki(page).click();
  await bezUwag(page);
});

test('pusta kartka i wybór płaszczyzny z ukosa', async ({ page, isMobile }) => {
  await otworz(page, 'Narysuj sam');
  await bezUwag(page);

  if (isMobile) {
    await page.getByRole('button', { name: 'Skąd patrzysz' }).tap();
    await bezUwag(page);
    await page.getByRole('menuitem', { name: 'Z ukosa' }).tap();
  } else await page.getByRole('button', { name: 'Z ukosa' }).click();

  await bezUwag(page);
});

for (const okno of [null, { width: 820, height: 1000 }]) {
  test(`pióro w przestrzeni, okno ${okno?.width ?? 'zwykłe'}: osie, stal, następny krok i zaznaczony pręt`, async ({ page, isMobile }) => {
    test.skip(isMobile && okno !== null, 'Telefon ma jedną szerokość.');

    if (okno) await page.setViewportSize(okno);

    await otworz(page, 'Narysuj sam');
    await page.getByText('W przestrzeni', { exact: true }).click();

    if (isMobile) await page.getByRole('button', { name: 'Więcej o pręcie' }).click();

    await page.getByRole('button', { name: 'Osie konstrukcyjne' }).click();
    await page.getByText('Stal', { exact: true }).click();
    await bezUwag(page, 'osie i stal');

    for (const q of [{ x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }]) {
      await ustoi(page, () => rysunek(page).getAttribute('data-kamera'));

      const [x, y] = await naEkranie(page, q);

      await (isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    }

    await expect(page.getByRole('button', { name: /^Postaw na słupach/ })).toBeVisible();
    await bezUwag(page, 'następny krok');
    await page.getByRole('button', { name: /^Postaw na słupach/ }).click();
    await page.getByRole('button', { name: /^Pręty/ }).click();
    await page.getByRole('button', { name: /^Rygiel AB/ }).click();
    await bezUwag(page, 'zaznaczony pręt stalowy');
  });
}

test('gotowa rama i otwarte wiersze', async ({ page }) => {
  await otworz(page, 'Rama');
  await bezUwag(page);

  for (const wiersz of ['Kształt', 'Pręty', 'Obciążenia']) {
    await page.getByRole('button', { name: new RegExp(`^${wiersz}.*\\d`) }).click();
    await bezUwag(page);
  }
});

test('rama: zaznaczone obciążenie, pręt i wszystko naraz', async ({ page }) => {
  await otworz(page, 'Rama');
  await page.getByRole('button', { name: /^Obciążenia.*\d/ }).click();
  await page.getByRole('button', { name: /^Obciążenie, rygiel/ }).click();
  await bezUwag(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('button', { name: /^Rygiel CD/ }).click();
  await bezUwag(page);
  await page.keyboard.press('ControlOrMeta+a');
  await expect(page.getByRole('region', { name: /^Węzły/ })).toBeVisible();
  await bezUwag(page);
});

test('rama: wykresy i tabele', async ({ page }) => {
  await otworz(page, 'Rama');
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Wykresy' }).click();
  await expect(page.getByRole('img', { name: /^Moment zginający/ })).toBeVisible();
  await bezUwag(page);
  await page.getByRole('button', { name: 'Tabela', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Tabele wyników' })).toBeVisible();
  await bezUwag(page);
});

test('rama: prawy pasek i rygiel otwarty jak belka', async ({ page }) => {
  await otworz(page, 'Rama');
  await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();
  await bezUwag(page);
  await page.getByRole('banner').getByRole('button', { name: 'Schowaj', exact: true }).click();
  await page.getByRole('button', { name: /^Otwórz rygiel/ }).click();
  await expect(odpowiedz(page)).toHaveText(/^Rygiel CD wytrzyma/);
  await bezUwag(page);
});

test('wykresy ramy w połowie ekranu laptopa: każdy widok mieści swoje przyciski i napisy', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Telefon ma jedną szerokość.');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await otworz(page, 'Rama');
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Wykresy' }).click();

  for (const width of [638, 820, 958]) {
    await page.setViewportSize({ width, height: 677 });

    for (const [przycisk, widok] of [['Wyboczenie', 'Wyboczenie ramy'], ['Nośność graniczna', 'Nośność graniczna ramy'], ['Siły', 'Wykresy'], ['Tabela', 'Tabele wyników']] as const) {
      await page.getByRole('main').getByRole('button', { name: przycisk, exact: true }).click();
      await expect(page.getByRole('region', { name: widok, exact: true })).toBeVisible();
      expect.soft(await bledyOdstepow(page), `${widok}, okno ${width} px`).toEqual([]);
    }
  }
});

test('całą ramę da się obejrzeć i otworzyć z klawiatury', async ({ page }) => {
  await otworz(page, 'Rama');
  await page.keyboard.press('p');
  await page.getByRole('button', { name: /^Rygiel CD/ }).press('Enter');
  await expect(page.getByRole('region', { name: 'Rygiel CD' })).toBeVisible();
  await rysunek(page).focus();
  await page.keyboard.press('Enter');
  await expect(odpowiedz(page)).toHaveText(/^Rygiel CD wytrzyma/);
});
