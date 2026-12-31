import { teksty } from './lista.ts';
import { cosSieRusza, gdzieSieRusza } from './ruch-na-ekranie.ts';
import { dane, expect, menuBelki, odpowiedz, otworzGrupe, test, zMenu } from './zaplecze.ts';

const WIDOKI = {
  Belka: ['3D', 'Wykresy', 'Próba', 'Obliczenia'],
  'Belka stalowa': ['3D', 'Obliczenia'],
  Słup: ['3D', 'Wykresy', 'Próba', 'Obliczenia'],
  Stopa: ['3D', 'Wykresy', 'Obliczenia'],
  Strop: ['Rzut', '3D', 'Obliczenia'],
  Ściana: ['3D', 'Wykresy', 'Obliczenia'],
  Płyta: ['3D', 'Wykresy', 'Obliczenia'],
  'Rama z projektu': ['3D', 'Wykresy', 'Obliczenia'],
  Kratownica: ['3D', 'Wykresy'],
  'Rama w 3D': ['3D', 'Wykresy'],
};

const STRONY = ['Znajdź belkę', 'Dowolny przekrój', 'Otwórz z Robota albo SAF', 'Porównaj z innym wynikiem', 'Mechanika budowli', 'Stan naprężenia', 'Nacisk na grunt', 'Zadanie dla studentów', 'Dokładność programu', 'Szybki algorytm'];

test.describe('konstrukcje', () => {
  test.use({ pierwszyRaz: true });

  for (const [karta, widoki] of Object.entries(WIDOKI)) {
    for (const widok of widoki) {
      test(`${karta}, ${widok}: nic nie rusza się samo w żadnym oknie`, async ({ page }) => {
        await page.goto('/');
        await page.getByRole('button', { name: karta, exact: true }).click();
        await expect(odpowiedz(page)).toBeVisible();
        const zakladki = page.getByRole('navigation', { name: 'Widok' }).getByRole('button');
        expect(await teksty(zakladki)).toEqual(widoki);
        await zakladki.filter({ hasText: widok }).click();
        expect(await gdzieSieRusza(page, (okno) => page.setViewportSize(okno))).toEqual([]);
      });
    }
  }
});

test('otwarte menu nie rusza się samo', async ({ page }) => {
  await page.goto('/');
  await menuBelki(page).click();
  await expect(page.getByRole('menu')).toBeVisible();
  expect(await cosSieRusza(page)).toBeNull();
});

test('pasek przewijania staje w marginesie, więc pola danych nie przesuwają się, gdy się pokaże', async ({ page }) => {
  const pole = dane(page).getByRole('textbox', { name: /^Długość/ });
  const przewijane = page.locator('#lewy-pasek > div').first();
  const zajmujePasek = () => przewijane.evaluate((e) => e.getBoundingClientRect().width - e.clientWidth);

  await page.setViewportSize({ width: 1280, height: 1200 });
  await page.goto('/');
  await otworzGrupe(page, 'Długość i podpory');
  await expect.poll(zajmujePasek).toBe(0);
  const bezPaska = await pole.boundingBox();
  expect(bezPaska).not.toBeNull();

  await page.setViewportSize({ width: 1280, height: 480 });
  await expect.poll(zajmujePasek).toBeGreaterThan(5);
  expect(await pole.boundingBox()).toMatchObject({ x: bezPaska?.x, width: bezPaska?.width });
});

for (const strona of STRONY) {
  test(`${strona}: strona nie rusza się sama w żadnym oknie`, async ({ page }) => {
    await page.goto('/');
    await expect(menuBelki(page)).toBeVisible();
    await zMenu(page, strona);
    await expect(page.getByRole('main')).toBeVisible();
    expect(await gdzieSieRusza(page, (okno) => page.setViewportSize(okno))).toEqual([]);
  });
}
