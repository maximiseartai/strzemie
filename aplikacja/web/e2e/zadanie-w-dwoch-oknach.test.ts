import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { expect, test, zMenu } from './zaplecze.ts';

const tytul = (page: Page) => page.getByRole('textbox', { name: 'Tytuł zadania' });

const pytanie = (page: Page) => page.getByRole('dialog', { name: 'Która wersja ma zostać?' });

const naLiscie = (page: Page, nazwa: string | RegExp) => page.getByRole('listitem').getByRole('button', { name: nazwa });

const zapisane = (page: Page, tekst: string): Promise<void> => expect.poll(() => page.evaluate(() => new Promise<string>((gotowe) => {
  const baza = indexedDB.open('strzemie', 1);

  baza.onsuccess = () => {
    const wszystko = baza.result.transaction('szuflady').objectStore('szuflady').getAll();
    wszystko.onsuccess = () => { gotowe(JSON.stringify(wszystko.result)); };
  };
}))).toContain(tekst);

async function toSamoWDwochOknach(page: Page): Promise<Page> {
  await page.goto('/');
  await zMenu(page, 'Zadanie dla studentów');
  await page.getByRole('button', { name: /^Rozpiętość AB: / }).click();
  await page.keyboard.press('Escape');
  await tytul(page).fill('Kolokwium');
  await zapisane(page, '"tytul":"Kolokwium"');
  const drugie = await page.context().newPage();
  await drugie.goto('/');
  await zMenu(drugie, 'Zadanie dla studentów');
  await naLiscie(drugie, /^Kolokwium/).click();
  await expect(tytul(drugie)).toHaveValue('Kolokwium');

  return drugie;
}

async function zmienioneWObu(page: Page): Promise<Page> {
  const drugie = await toSamoWDwochOknach(page);
  await tytul(page).fill('Kolokwium, grupa 1');
  await zapisane(page, 'Kolokwium, grupa 1');
  await tytul(drugie).fill('Kolokwium, grupa 2');
  await expect(pytanie(drugie)).toBeVisible();

  return drugie;
}

async function otworzoneZListy(page: Page, nazwa: string): Promise<void> {
  await page.reload();
  await zMenu(page, 'Zadanie dla studentów');
  await expect(naLiscie(page, /^Kolokwium/)).toHaveCount(1);
  await naLiscie(page, new RegExp(`^${nazwa}`)).click();
  await expect(tytul(page)).toHaveValue(nazwa);
  await expect(pytanie(page)).toHaveCount(0);
}

test('zmiana w obu oknach: drugie pyta i pokazuje, czym się różnią', async ({ page }) => {
  const drugie = await zmienioneWObu(page);
  await expect(pytanie(drugie)).toContainText('To zadanie zmieniono też w drugim oknie');
  await expect(pytanie(drugie).getByRole('row', { name: /^Tytuł/ }).getByRole('cell')).toHaveText(['Kolokwium, grupa 2', 'Kolokwium, grupa 1']);
  await expect(pytanie(drugie).getByRole('row')).toHaveCount(2);
  await bezUwag(drugie, 'pytanie o wersję zadania');
});

test('zostaje moja: na liście stoi jedna i następnym razem nikt nie pyta', async ({ page }) => {
  const drugie = await zmienioneWObu(page);
  await pytanie(drugie).getByRole('button', { name: 'Zostaw moją' }).click();
  await expect(pytanie(drugie)).toHaveCount(0);
  await otworzoneZListy(drugie, 'Kolokwium, grupa 2');
});

test('zostaje ta z drugiego okna, a „Wróć do mojej” oddaje moją', async ({ page }) => {
  const drugie = await zmienioneWObu(page);
  await pytanie(drugie).getByRole('button', { name: 'Weź z drugiego okna' }).click();
  await expect(tytul(drugie)).toHaveValue('Kolokwium, grupa 1');
  await drugie.getByRole('button', { name: 'Wróć do mojej' }).click();
  await expect(tytul(drugie)).toHaveValue('Kolokwium, grupa 2');
  await otworzoneZListy(drugie, 'Kolokwium, grupa 2');
});

test('zostają obie: moja jako kopia, a tamta pod swoją nazwą', async ({ page }) => {
  const drugie = await zmienioneWObu(page);
  await pytanie(drugie).getByRole('button', { name: 'Zapisz moją jako kopię' }).click();
  await expect(tytul(drugie)).toHaveValue('Kolokwium, grupa 2 (kopia)');
  await drugie.getByRole('button', { name: 'Inne zadania' }).click();
  await expect(naLiscie(drugie, /^Kolokwium/)).toHaveText([/^Kolokwium, grupa [12]/, /^Kolokwium, grupa [12]/]);
  await naLiscie(drugie, /^Kolokwium, grupa 1/).click();
  await expect(tytul(drugie)).toHaveValue('Kolokwium, grupa 1');
  await expect(pytanie(drugie)).toHaveCount(0);
});

test('okno zamknięte w pół zmiany nie kasuje wersji z drugiego: pytanie czeka na liście', async ({ page }) => {
  const drugie = await toSamoWDwochOknach(page);
  await tytul(page).fill('Kolokwium, grupa 1');
  await page.reload();
  await tytul(drugie).fill('Kolokwium, grupa 2');
  await drugie.reload();
  await zMenu(drugie, 'Zadanie dla studentów');
  await naLiscie(drugie, /^Kolokwium/).click();
  await expect(pytanie(drugie).getByRole('row', { name: /^Tytuł/ }).getByRole('cell')).toHaveText(['Kolokwium, grupa 2', 'Kolokwium, grupa 1']);
  await pytanie(drugie).getByRole('button', { name: 'Zostaw moją' }).click();
  await expect(tytul(drugie)).toHaveValue('Kolokwium, grupa 2');
});
