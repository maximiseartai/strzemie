import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { ile, teksty } from './lista.ts';
import { bezUwag } from './axe.ts';
import { kartki, pozaKartka } from './papier.ts';
import { doDruku, expect, odpowiedz, otworzWidok, test, wpisz } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const okno = (page: Page): Locator => page.getByRole('dialog', { name: 'Rysunek zbrojenia' });

const liczby = async (page: Page, wiersz: RegExp): Promise<number[]> => (await teksty(okno(page).getByRole('row', { name: wiersz }).getByRole('cell'))).slice(2).map((t) => Number(t.replace(/\s/g, '').replace(',', '.')));

async function otworzElement(page: Page, karta: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: karta, exact: true }).click();
  await expect(odpowiedz(page)).toBeVisible();
}

const ELEMENTY = [
  { karta: 'Słup', rysunki: ['Słup z boku', 'Przekrój A', 'Przekrój B, na zakładzie', 'Kształt pozycji 2'] },
  { karta: 'Stopa', rysunki: ['Przekrój stopy wzdłuż L', 'Przekrój stopy wzdłuż B', 'Rzut stopy'] },
  { karta: 'Płyta', rysunki: ['Pręty dolne', 'Pręty górne'] },
] as const;

for (const { karta, rysunki } of ELEMENTY) {
  test(`${karta}: rysunek w skali, wykaz, który się dodaje, kartki bez uciętej treści i plik DXF`, async ({ page, browserName }) => {
    await otworzElement(page, karta);
    await doDruku(page, 'Rysunek zbrojenia');

    for (const nazwa of rysunki) await expect(okno(page).getByRole('img', { name: nazwa, exact: true })).toBeVisible();
    const [masy, razem] = [await liczby(page, /^Masa, kg/), await liczby(page, /^Masa stali B500SP, kg/)];
    expect(masy.reduce((s, m) => s + m, 0)).toBeCloseTo(razem[0]!, 6);
    expect(razem[0]).toBeGreaterThan(30);

    for (const [format, rozmiar] of [['A4', '297x210'], ['A3', '420x297']] as const) {
      await okno(page).getByRole('button', { name: format, exact: true }).click();
      await expect(okno(page).getByRole('article').first()).toHaveAttribute('data-format', format);
      expect(await pozaKartka(okno(page).getByRole('article'))).toEqual([]);

      if (browserName === 'chromium') expect(new Set((await kartki(page)).map((k) => `${k.szerokosc}x${k.wysokosc}`))).toEqual(new Set([rozmiar]));
    }

    const [plik] = await Promise.all([page.waitForEvent('download'), okno(page).getByRole('button', { name: 'Pobierz DXF' }).click()]);
    const dxf = await readFile((await plik.path())!, 'utf8');
    expect(dxf).toContain('AC1009');
    expect(dxf).toContain(`Wykaz stali: `);
    expect(dxf).toContain(String(razem[0]!.toFixed(1)).replace('.', ','));
  });
}

test('płyta w skali, w której nie mieści się na kartce, idzie w częściach, z planem podziału i bez uciętej treści', async ({ page, browserName }) => {
  await otworzElement(page, 'Płyta');
  await doDruku(page, 'Rysunek zbrojenia');
  const rysunek = (name: string): Locator => okno(page).getByRole('img', { name, exact: true });
  await expect(rysunek('Pręty dolne')).toBeVisible();
  await expect(rysunek('Podział rzutu')).toHaveCount(0);

  await okno(page).getByRole('combobox', { name: 'Skala' }).click();
  await page.getByRole('option', { name: '1:25', exact: true }).click();
  await expect(rysunek('Pręty dolne')).toHaveCount(0);
  await expect(rysunek('Pręty dolne, część 1 z 2')).toContainText('dalej część 2');
  await expect(rysunek('Pręty dolne, część 2 z 2')).toContainText('dalej część 1');
  await expect(rysunek('Podział rzutu')).toContainText('6000');
  await expect(okno(page).getByText('Ten sam numer na kilku częściach to te same pręty')).toHaveCount(1);
  expect(await pozaKartka(okno(page).getByRole('article'))).toEqual([]);

  if (browserName === 'chromium') expect(await kartki(page)).toEqual(Array.from({ length: await ile(okno(page).getByRole('article'), 3) }, () => ({ szerokosc: 297, wysokosc: 210 })));

  await okno(page).getByRole('button', { name: 'A2', exact: true }).click();
  await expect(rysunek('Pręty dolne')).toBeVisible();
  await expect(rysunek('Podział rzutu')).toHaveCount(0);
});

test('słup sam: wysokość rygla i pręty na wyższe piętro zmieniają długość pręta', async ({ page, browserName }) => {
  await otworzElement(page, 'Słup');
  await doDruku(page, 'Rysunek zbrojenia');
  const dlugosc = async (): Promise<number> => Number((await okno(page).getByRole('table', { name: 'Wykaz stali' }).getByRole('row').nth(2).getByRole('cell').nth(3).innerText()).replace(/\s/g, ''));
  const brakRygla = okno(page).getByText('Program nie wie, jaki rygiel stoi na słupie');
  await expect(brakRygla).toBeVisible();
  const bezRygla = await dlugosc();

  if (browserName === 'chromium') await bezUwag(page, 'rysunek zbrojenia');

  await wpisz(okno(page).getByRole('textbox', { name: 'Wysokość rygla na słupie, mm' }), '500');
  await expect(brakRygla).toHaveCount(0);
  const wRyglu = await dlugosc();
  expect(wRyglu).toBeGreaterThan(bezRygla + 200);

  await okno(page).getByRole('button', { name: 'Idą wyżej' }).click();
  await expect.poll(dlugosc).toBeGreaterThan(wRyglu + 500);
});

test('stopa ramy ma pręty startowe z tego słupa, który na niej stoi', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama z projektu', exact: true }).click();
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('region', { name: 'Stopy', exact: true }).getByRole('button', { name: /^Otwórz stopę pod słupem B, N max/ }).click();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
  await doDruku(page, 'Rysunek zbrojenia');
  await expect(okno(page).getByRole('article').first()).toContainText('Stopa pod słupem B');
  await expect(okno(page).getByRole('img', { name: 'Kształt pozycji 2' })).toContainText('6⌀20');
  await expect(okno(page).getByRole('img', { name: 'Przekrój stopy wzdłuż L' })).toContainText('zakład 1010');
});
