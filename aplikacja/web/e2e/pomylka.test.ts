import type { Page } from '@playwright/test';
import { NAZWY_POMYLEK, POMYLKI } from '@strzemie/silnik';
import { policzPomylki, type MozliwaPomylka } from '../src/pomylka/licz.ts';
import { bezUwag } from './axe.ts';
import { STARTOWA } from './silnik.ts';
import { expect, odpowiedz, test, zamknijGrupe } from './zaplecze.ts';

const LISTA = policzPomylki(STARTOWA);

const mozliwa = (id: MozliwaPomylka['id']): MozliwaPomylka => LISTA.find((p): p is MozliwaPomylka => p.ok && p.id === id)!;

const zPomylka = (page: Page) => page.getByRole('figure').filter({ has: page.getByRole('group', { name: 'Belka z pomyłką' }) });

async function otworzPomylke(page: Page): Promise<void> {
  const wejscie = page.getByRole('button', { name: 'Błąd na budowie' });

  if (!(await wejscie.isVisible())) await zamknijGrupe(page);

  await wejscie.click();
  await expect(page.getByRole('heading', { name: 'Co, jeśli na budowie ktoś się pomyli?' })).toBeVisible();
}

test('druga belka zjeżdża spod pierwszej, traci co drugie strzemię i staje obok', async ({ page }) => {
  await page.goto('/');
  await otworzPomylke(page);

  await expect(page.getByRole('group', { name: 'Belka jak w projekcie' })).toBeVisible();
  await expect(zPomylka(page)).not.toHaveAttribute('data-pod');
  await expect(zPomylka(page)).toContainText(mozliwa('coDrugieStrzemie').zmiana);
  await expect(page.getByRole('radio', { name: NAZWY_POMYLEK.coDrugieStrzemie })).toBeChecked();
  await expect(page.getByRole('radio')).toHaveCount(POMYLKI.length);

  const [gora, dol] = await Promise.all([page.getByRole('group', { name: 'Belka jak w projekcie' }).boundingBox(), page.getByRole('group', { name: 'Belka z pomyłką' }).boundingBox()]);
  await expect.poll(async () => (await page.getByRole('group', { name: 'Belka z pomyłką' }).boundingBox())!.y).toBeGreaterThanOrEqual(gora!.y + gora!.height - 1);
  expect(dol!.width).toBeCloseTo(gora!.width, 0);
});

test('pomyłkę wybiera się strzałkami, a Esc wraca do belki, która się nie zmieniła', async ({ page, serwer }) => {
  await page.goto('/');
  const przedtem = await odpowiedz(page).textContent();
  await otworzPomylke(page);
  await page.getByRole('radio', { name: NAZWY_POMYLEK.coDrugieStrzemie }).focus();

  for (const id of ['gorneNaDole', 'zgubionyPret', 'pretyOsiadly'] as const) {
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: NAZWY_POMYLEK[id] })).toBeChecked();
    await expect(zPomylka(page)).toContainText(mozliwa(id).zmiana);
  }

  await page.keyboard.press('Escape');
  await expect(odpowiedz(page)).toHaveText(przedtem!);
  expect(await serwer.lista()).toEqual([]);
});

test.describe('mniej ruchu', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('druga belka od razu stoi obok, bez zjazdu', async ({ page }) => {
    await page.goto('/');
    await otworzPomylke(page);
    await expect(zPomylka(page)).not.toHaveAttribute('data-pod');
    await expect(zPomylka(page)).toHaveCSS('transition-duration', '0s');
  });
});

test('strona nie ma błędów dostępności', async ({ page }) => {
  await page.goto('/');
  await otworzPomylke(page);
  await expect(zPomylka(page)).not.toHaveAttribute('data-pod');
  await bezUwag(page, 'Błąd na budowie', { takzeLekkie: true });
});
