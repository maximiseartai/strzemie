import type { Page } from '@playwright/test';
import { przykryte } from './przykryte.ts';
import { expect, odpowiedz, otworzGrupe, test, wpisz, zamknijGrupe, zMenu } from './zaplecze.ts';

async function plikDoPola(page: Page, nazwaPola: string): Promise<void> {
  await page.locator(`input[type="file"][aria-label="${nazwaPola}"]`).setInputFiles({ name: 'zly.json', mimeType: 'application/json', buffer: Buffer.from('{"nazwa": "x"}') });
}

async function zadanieZInnaBelka(page: Page): Promise<void> {
  await zMenu(page, 'Zadanie dla studentów');
  await page.getByRole('button', { name: 'Wróć do belki' }).click();
  await otworzGrupe(page, 'Kształt');
  await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }).first(), '600');
  await zMenu(page, 'Zadanie dla studentów');
}

const NA_BELCE = {
  'zadanie wzięło belkę z ekranu': async (page) => {
    await zadanieZInnaBelka(page);
    await page.getByRole('button', { name: 'Weź belkę z ekranu' }).click();
  },
  'zły plik z zadaniem': async (page) => {
    await zMenu(page, 'Zadanie dla studentów');
    await page.getByRole('button', { name: 'Inne zadania' }).click();
    await plikDoPola(page, 'Plik zadania');
  },
  'zastosowana propozycja': async (page) => {
    await otworzGrupe(page, 'Obciążenia');
    await wpisz(page.getByRole('textbox', { name: 'Użytkowe, wartość, kN/m' }), '20');
    await zamknijGrupe(page);
    await page.getByRole('button', { name: 'Zaproponuj zmiany' }).click();
    await page.getByRole('button', { name: 'Zastosuj' }).click();
  },
  'znaleziona belka': async (page) => {
    await page.getByRole('main').getByRole('button', { name: 'Znajdź belkę' }).click();
    await page.getByRole('button', { name: 'Weź tę belkę' }).click();
  },
  'strop zastąpił obciążenia': async (page) => {
    await otworzGrupe(page, 'Obciążenia');
    await page.getByRole('button', { name: 'Dodaj: Strop' }).click();
  },
  'skopiowany link': (page) => zMenu(page, 'Skopiuj link do belki'),
  'usunięty projekt na liście': async (page) => {
    await otworzGrupe(page, 'Kształt');
    await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }).first(), '600');
    await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
    await zMenu(page, 'Projekty');
    await page.getByRole('dialog', { name: 'Projekty' }).getByRole('button', { name: /^Usuń „/ }).click();
  },
} satisfies Record<string, (page: Page) => Promise<void>>;

test('to samo powiadomienie drugi raz odświeża się w miejscu, zamiast stanąć na poprzednim', async ({ page }) => {
  const naEkranie = page.locator('[data-powiadomienie]:not([data-ending-style])');
  await page.goto('/');
  await zMenu(page, 'Zadanie dla studentów');
  await page.getByRole('button', { name: 'Rozpiętość AB: ' }).click();
  await page.keyboard.press('Escape');

  for (let raz = 0; raz < 3; raz++) {
    await page.getByRole('button', { name: 'Skopiuj link' }).click();
    await expect(naEkranie).toHaveCount(1);
    await expect(naEkranie).toHaveText(/^(Skopiowano link|Link jest w pasku adresu)/);
    await expect(naEkranie).toHaveCSS('opacity', '1');
  }
});

const PIERWSZY_EKRAN = { 'Rama z projektu': 'Skopiuj link do konstrukcji', Słup: 'Skopiuj link do słupa', Stopa: 'Skopiuj link do konstrukcji', Ściana: 'Skopiuj link do ściany', Płyta: 'Skopiuj link do płyty', Strop: 'Skopiuj link do stropu' } as const;

for (const [kiedy, doprowadz] of Object.entries(NA_BELCE)) {
  test(`${kiedy}: powiadomienie niczego do naciśnięcia nie przykrywa`, async ({ page }) => {
    await page.goto('/');
    await doprowadz(page);
    await expect.poll(() => przykryte(page)).toEqual([]);
  });
}

test.describe('na pozostałych elementach', () => {
  test.use({ pierwszyRaz: true });

  for (const [karta, polecenie] of Object.entries(PIERWSZY_EKRAN)) {
    test(`${karta}: powiadomienie o linku niczego do naciśnięcia nie przykrywa`, async ({ page }) => {
      await page.goto('/');
      await page.getByRole('main').getByRole('button', { name: karta, exact: true }).click();
      await expect(odpowiedz(page)).toBeVisible();
      await zMenu(page, polecenie);
      await expect.poll(() => przykryte(page)).toEqual([]);
    });
  }
});
