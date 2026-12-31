import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';
import { wczytajSaf, wczytajStr, type UkladZPliku } from '@strzemie/wymiana';
import { czytajXlsx } from '../../../pakiety/wymiana/src/xlsx.ts';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { rysunek } from './rysownik.ts';
import { expect, odpowiedz, test, zMenu } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

async function otworzRame(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
}

async function pobrany(page: Page, przycisk: string): Promise<{ plik: Download; bajty: Uint8Array<ArrayBuffer> }> {
  const [plik] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: przycisk, exact: true }).click()]);

  return { plik, bajty: new Uint8Array(await readFile(await plik.path())) };
}

const prety = (odczyt: { ok: true; wartosc: UkladZPliku } | { ok: false }): number => (odczyt.ok ? odczyt.wartosc.uklad.prety.length : 0);

test('rama jedzie do Robota i wraca: kartka z pięcioma krokami i trzema liczbami, potem ten sam plik otwiera całą ramę', async ({ page }) => {
  await otworzRame(page);
  await zMenu(page, 'Zabierz do Robota');

  const kartka = page.getByRole('main');

  await expect(kartka.getByRole('list').filter({ hasText: 'Porównaj trzy liczby' }).getByRole('listitem')).toHaveCount(5);
  await expect(kartka.getByRole('table').first().getByRole('row')).toHaveCount(4);

  const { plik, bajty } = await pobrany(page, 'Zapisz plik .str');

  expect(plik.suggestedFilename()).toMatch(/\.str$/);
  expect(prety(wczytajStr(bajty))).toBe(3);

  await zMenu(page, 'Otwórz z Robota albo SAF');
  await page.getByLabel('Plik z Robota').setInputFiles({ name: 'z-robota.str', mimeType: 'text/plain', buffer: Buffer.from(bajty) });
  await page.getByRole('button', { name: 'Otwórz całą konstrukcję' }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await expect(page.getByRole('listitem').getByRole('button', { name: 'Rygiel CD' })).toBeVisible();
});

test('SAF: plik zapisany i otwarty z powrotem jest tą samą ramą', async ({ page }) => {
  await otworzRame(page);
  await zMenu(page, 'Zabierz do Robota');
  await page.getByRole('button', { name: 'RFEM, SCIA i inne' }).click();
  await expect(page.getByRole('list', { name: 'Czego plik nie przenosi' })).toBeVisible();

  const { bajty } = await pobrany(page, 'Zapisz plik SAF');

  expect(prety(await wczytajSaf(bajty))).toBe(3);

  await zMenu(page, 'Otwórz z Robota albo SAF');
  await page.getByLabel('Plik z Robota').setInputFiles({ name: 'z-rfem.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(bajty) });
  await expect(odpowiedz(page)).toHaveText('Konstrukcja: 4 węzły, 3 pręty');
  await page.getByRole('button', { name: 'Otwórz konstrukcję' }).click();
  await expect(rysunek(page)).toBeVisible();
});

test('tabele ramy zapisują się do pliku Excela', async ({ page }) => {
  await otworzRame(page);
  await page.getByRole('button', { name: 'Wykresy', exact: true }).click();
  await page.getByRole('button', { name: 'Tabela', exact: true }).click();

  const { plik, bajty } = await pobrany(page, 'Do Excela');

  expect(plik.suggestedFilename()).toMatch(/tabele\.xlsx$/);
  expect((await czytajXlsx(bajty)).map((a) => a.nazwa)).toEqual(['Siły w prętach', 'Reakcje podpór', 'Przemieszczenia węzłów', 'Ugięcia przęseł']);
});

test('strony wymiany: kontrast, opisy i odstępy', async ({ page }) => {
  await otworzRame(page);
  await zMenu(page, 'Zabierz do Robota');
  await expect(page.getByRole('button', { name: 'Zapisz plik .str' })).toBeEnabled();
  await bezUwag(page, 'Robot');
  expect(await bledyOdstepow(page)).toEqual([]);
  await page.getByRole('button', { name: 'RFEM, SCIA i inne' }).click();
  await expect(page.getByRole('button', { name: 'Zapisz plik SAF' })).toBeEnabled();
  await bezUwag(page, 'SAF');
  expect(await bledyOdstepow(page)).toEqual([]);
});
