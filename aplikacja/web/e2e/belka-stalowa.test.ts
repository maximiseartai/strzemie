import type { Locator, Page } from '@playwright/test';
import { belkaStalowaNaStart, ID_BELKI_STALOWEJ, ustawKtoTrzyma, ustawProfilBelki, zmienElementStalowy } from '@strzemie/edycja/belka-stalowa';
import { koduj } from '@strzemie/edycja/kod';
import { policzBelkeStalowa, type Uklad } from '@strzemie/uklady';
import { odpowiedzStali } from '../src/stal/slowa.ts';
import { bezUwag } from './axe.ts';
import { dane, expect, odpowiedz, otworzSzczegoly, otworzWidok, test } from './zaplecze.ts';

const START = belkaStalowaNaStart();

function zdanie(u: Uklad): string {
  const w = policzBelkeStalowa(u, ID_BELKI_STALOWEJ);

  if (!w.ok) throw new Error('Belka stalowa z testu ma się policzyć.');

  return odpowiedzStali(w).zdanie;
}

const rysunek = (page: Page): Locator => page.getByRole('group', { name: 'Rysunek belki stalowej' });

const ktoTrzyma = (page: Page, kto: 'Nic' | 'Belki' | 'Płyta'): Locator => page.getByRole('group', { name: 'Kto trzyma górny pas' }).getByRole('button', { name: kto, exact: true });

async function otworz(page: Page): Promise<void> {
  await page.goto(`/#konstrukcja=${await koduj(START)}`);
  await expect(odpowiedz(page)).toHaveText(zdanie(START));
  await expect(rysunek(page).locator('canvas')).toBeVisible();
}

test.skip(({ isMobile }) => isMobile, 'Belka stalowa jest na komputery i laptopy.');

test('ten, kto trzyma górny pas, decyduje, czy belka wytrzyma', async ({ page }) => {
  await otworz(page);
  await expect(page.getByRole('heading', { name: 'Kto trzyma górny pas?' })).toBeVisible();
  await expect(rysunek(page)).toContainText('to już tylko pokaz');

  await ktoTrzyma(page, 'Belki').click();
  await expect(odpowiedz(page)).toHaveText(zdanie(ustawKtoTrzyma(START, 'belki')));
  await expect(rysunek(page)).toContainText('Górny pas wychyla się w bok');

  await ktoTrzyma(page, 'Płyta').click();
  await expect(odpowiedz(page)).toHaveText(zdanie(ustawKtoTrzyma(START, 'plyta')));
  await expect(rysunek(page)).toContainText('Belka ugina się o');
  await bezUwag(page);
});

test('mocniejszy profil bierze się jednym kliknięciem i jednym cofnięciem oddaje', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Weź IPE 360' }).click();
  await expect(odpowiedz(page)).toHaveText(zdanie(ustawProfilBelki(START, 'IPE 360')));
  await expect(dane(page)).toContainText('Lżejszy profil nie wystarczy.');
  await expect(dane(page).getByRole('button', { name: /^Profil/ })).toContainText('IPE 360');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(odpowiedz(page)).toHaveText(zdanie(START));
});

test('z listy warunków przechodzi się do rachunku, a metoda z zakładki Norma zmienia wynik', async ({ page }) => {
  await otworz(page);
  await odpowiedz(page).getByRole('button').click();
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: /^Zwichrzenie/ }).click();
  await expect(page.getByRole('button', { name: /^Zwichrzenie/ })).toHaveAttribute('aria-expanded', 'true');
  await bezUwag(page);

  await otworzWidok(page, '3D');
  await ktoTrzyma(page, 'Belki').click();
  await otworzSzczegoly(page, 'Norma');
  await page.getByRole('combobox', { name: 'Metoda' }).click();
  await page.getByRole('option', { name: /^Ogólna/ }).click();
  await expect(odpowiedz(page)).toHaveText(zdanie(zmienElementStalowy(ustawKtoTrzyma(START, 'belki'), { metoda: 'ogolna' })));
  await bezUwag(page);
});

for (const [width, height] of [[1366, 690], [1280, 640]] as const) {
  test(`w oknie ${width}×${height} odpowiedź, pytanie i dane widać bez przewijania`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await otworz(page);

    for (const co of [odpowiedz(page), page.getByRole('heading', { name: 'Kto trzyma górny pas?' }), ktoTrzyma(page, 'Płyta'), page.getByRole('button', { name: 'Weź IPE 360' }), dane(page).getByRole('button', { name: /^Stal/ })]) {
      await expect(co).toBeInViewport({ ratio: 1 });
    }

    await expect(rysunek(page).getByText('6,00\u202fm')).toBeInViewport({ ratio: 1 });
  });
}
