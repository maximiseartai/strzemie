import type { Page } from '@playwright/test';
import { kartki, poUlozeniu, pozaKartka } from './papier.ts';
import { doOpisu, expect, odpowiedz, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const AUTOR = 'Jan Próbny';

const A4 = { szerokosc: 210, wysokosc: 297 };

const opis = (page: Page) => page.getByRole('dialog', { name: 'Opis', exact: true });

async function otworzOpis(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Słup', exact: true }).click();
  await expect(odpowiedz(page)).toBeVisible();
  await doOpisu(page);
  await poUlozeniu(page);
}

test('strona tytułowa: program pamięta autora na tym komputerze i nigdzie go nie wysyła', async ({ page, serwer }) => {
  const wyslane: string[] = [];
  page.on('request', (r) => { wyslane.push(`${r.url()} ${r.postData() ?? ''}`); });
  await page.goto('/');
  await otworzOpis(page);
  const przed = (await kartki(page)).length;

  await opis(page).getByRole('button', { name: 'Strona tytułowa' }).click();
  const pola = page.getByRole('dialog', { name: 'Strona tytułowa' });
  await pola.getByRole('textbox', { name: 'Temat' }).fill('Projekt słupa');
  await pola.getByRole('textbox', { name: 'Autor' }).fill(AUTOR);
  await page.keyboard.press('Escape');

  const pierwsza = opis(page).getByRole('article').first();
  await expect(pierwsza.getByRole('heading', { name: 'Projekt słupa' })).toBeVisible();
  await expect(pierwsza).toContainText(AUTOR);
  await expect(pierwsza).not.toContainText('Prowadzący');
  expect(await pozaKartka(opis(page).getByRole('article'))).toEqual([]);
  expect(await kartki(page)).toEqual(Array.from({ length: przed + 1 }, () => A4));

  await page.reload();
  await expect(odpowiedz(page)).toBeVisible();
  await doOpisu(page);
  await expect(opis(page).getByRole('article').first()).toContainText(AUTOR);
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
  expect(JSON.stringify(await serwer.projekt())).not.toContain(AUTOR);
  expect(wyslane.filter((w) => w.includes(AUTOR) || w.includes(encodeURIComponent(AUTOR)))).toEqual([]);
});
