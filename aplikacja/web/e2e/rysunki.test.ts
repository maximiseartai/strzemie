import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { rozpakujBajty } from '@strzemie/wymiana';
import { ile } from './lista.ts';
import { poUlozeniu } from './papier.ts';
import { expect, odpowiedz, otworzWidok, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const rysunki = (page: Page) => page.getByRole('dialog', { name: 'Rysunki do pobrania' });

async function otworz(page: Page, konstrukcja: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: konstrukcja, exact: true }).click();
  await expect(odpowiedz(page)).toBeVisible();
}

async function pobierz(page: Page, przycisk: string): Promise<{ nazwa: string; tresc: Uint8Array<ArrayBuffer> }> {
  const [plik] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), rysunki(page).getByRole('button', { name: przycisk, exact: true }).click()]);

  return { nazwa: plik.suggestedFilename(), tresc: new Uint8Array(await readFile((await plik.path())!)) };
}

test('wykres ramy z ekranu zapisuje się pod swoją nazwą, z tytułem i jasnym wypełnieniem', async ({ page }) => {
  await otworz(page, 'Rama z projektu');
  await otworzWidok(page, 'Wykresy');
  await page.getByRole('button', { name: 'Rysunki do pobrania' }).click();

  const svg = await pobierz(page, 'SVG: Rama z projektu, obwiednia, moment zginający');
  expect(svg.nazwa).toBe('Rama z projektu, obwiednia, moment zginający.svg');
  const zapis = new TextDecoder().decode(svg.tresc);
  expect(zapis).toContain('Obwiednia: moment zginający, kNm</text>');
  expect(zapis).toMatch(/fill-opacity="0\.15"/);
  expect(zapis).not.toMatch(/oklab|var\(|color-mix|rgba/);

  const png = await pobierz(page, 'PNG: Rama z projektu, obwiednia, siła poprzeczna');
  expect(png.nazwa).toBe('Rama z projektu, obwiednia, siła poprzeczna.png');
  expect(new TextDecoder('latin1').decode(png.tresc.subarray(1, 4))).toBe('PNG');
});

test('wykres belki z ekranu ma w pliku szerokość kartki, oś i ani śladu kursora', async ({ page }) => {
  await otworz(page, 'Belka');
  await otworzWidok(page, 'Wykresy');
  await page.getByRole('button', { name: 'Rysunki do pobrania' }).click();
  const przycisk = await rysunki(page).getByRole('button', { name: /^SVG: .*moment zginający$/ }).getAttribute('aria-label');
  const zapis = new TextDecoder().decode((await pobierz(page, przycisk!)).tresc);
  expect(Number(/<svg[^>]* width="(\d+)/.exec(zapis)?.[1])).toBeLessThan(700);
  expect(zapis).toContain('>x, m</text>');
  expect(zapis.match(/<circle/g)).toHaveLength(1);
});

test('z opisu stropu wszystkie rysunki idą w jednym pliku, każdy pod nazwą swojej pozycji', async ({ page }) => {
  test.slow();
  await otworz(page, 'Strop');
  await page.getByRole('banner').getByRole('button', { name: 'Drukuj' }).click();
  await poUlozeniu(page);
  const przycisk = page.getByRole('dialog', { name: 'Opis' }).getByRole('button', { name: 'Rysunki do pobrania' });
  await przycisk.click();
  const ileRysunkow = await ile(rysunki(page).getByRole('listitem'), 15);
  const [lista, nadLista] = [await rysunki(page).boundingBox(), await przycisk.boundingBox()];
  expect(lista!.y).toBeGreaterThanOrEqual(nadLista!.y + nadLista!.height);

  const zip = await pobierz(page, 'PNG: wszystkie rysunki');
  expect(zip.nazwa).toBe('Strop hali, rysunki.zip');
  const plik = await rozpakujBajty(zip.tresc, 'zip');

  for (const nazwa of ['Żebro, moment zginający.png', 'Podciąg, siła poprzeczna.png', 'Słup, krzywa nośności.png']) expect((await plik(nazwa))?.length, nazwa).toBeGreaterThan(5000);
  await expect(rysunki(page).getByText(`Wszystkie, ${ileRysunkow}`)).toBeVisible();
});

test('skopiowany rysunek leży w schowku jako obraz', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Odczyt schowka w teście ma tylko Chromium.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await otworz(page, 'Rama z projektu');
  await otworzWidok(page, 'Wykresy');
  await page.getByRole('button', { name: 'Rysunki do pobrania' }).click();
  await rysunki(page).getByRole('button', { name: 'Kopiuj: Rama z projektu, obwiednia, moment zginający' }).click();
  await expect(page.getByText('Obraz skopiowany')).toBeVisible();
  expect(await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((p) => p.types))).toContain('image/png');
});
