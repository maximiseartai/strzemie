import type { Page } from '@playwright/test';
import { ile, odczytaj } from './lista.ts';
import { expect, odpowiedz, otworzWidok, test, ustoi } from './zaplecze.ts';

test.use({ pierwszyRaz: true, viewport: { width: 1280, height: 640 } });

interface Rozwiniety {
  readonly nazwa: string;
  readonly top: number;
  readonly widac: boolean;
}

const WIERSZE_OBLICZEN = {
  Belka: '[data-sprawdzenie]',
  Słup: '[data-sprawdzenie]',
  Stopa: '[data-rozdzial]',
};

const ILE_OD_KONCA = 4;

async function otworzWarunki(page: Page): Promise<void> {
  const zdanie = odpowiedz(page).getByRole('button');

  if ((await zdanie.getAttribute('aria-expanded')) !== 'true') await zdanie.click();
}

const warunki = (page: Page) => page.getByRole('region', { name: 'Odpowiedź' }).getByRole('listitem').getByRole('button');

async function rozwiniete(page: Page, wiersze: string): Promise<Rozwiniety[]> {
  const odczyt = () => odczytaj(page.getByRole('main').locator(wiersze), (lista) => JSON.stringify(lista.flatMap((e) => {
    if (!e.querySelector('[aria-expanded="true"]')) return [];
    const { top, bottom } = e.getBoundingClientRect();

    return [{ nazwa: e.textContent.slice(0, 40), top: Math.round(top), widac: top >= 0 && (bottom <= innerHeight || top < innerHeight / 2) }];
  })));

  const otwarte: Rozwiniety[] = JSON.parse(await ustoi(page, odczyt));

  return otwarte;
}

for (const [karta, wiersze] of Object.entries(WIERSZE_OBLICZEN)) {
  test(`${karta}: warunek wskazany przy otwartych obliczeniach rozwija się na widoku`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('main').getByRole('button', { name: karta, exact: true }).click();
    await expect(odpowiedz(page)).toBeVisible();
    await otworzWidok(page, 'Obliczenia');
    await otworzWarunki(page);
    const wszystkich = await ile(warunki(page), ILE_OD_KONCA);
    let przedtem = new Set<string>();

    for (let nr = 1; nr <= ILE_OD_KONCA; nr++) {
      await otworzWarunki(page);
      const warunek = warunki(page).nth(wszystkich - nr);
      const wskazany = (await warunek.textContent())!;
      await warunek.click();
      const teraz = await rozwiniete(page, wiersze);
      const nowe = teraz.filter(({ nazwa }) => !przedtem.has(nazwa));
      expect(teraz.length, `${wskazany} otwiera obliczenia`).toBeGreaterThan(0);
      expect(nowe.filter(({ widac }) => !widac), wskazany).toEqual([]);
      przedtem = new Set(teraz.map(({ nazwa }) => nazwa));
    }
  });
}
