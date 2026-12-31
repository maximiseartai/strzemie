import { momentyPrzedIPo, zdanieZmianyMomentow } from '@strzemie/edycja/momenty-po-rysach';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { wymagane } from '@strzemie/silnik/wspolne';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { rysunek } from './rysownik.ts';
import { expect, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

test('momenty po zarysowaniu: zdanie i wiersze z silnika, a powrót prowadzi do wykresów sił', async ({ page }) => {
  const rama = zbudujZaczatek('rama');
  const m = wymagane(momentyPrzedIPo(rama), 'momenty ramy po zarysowaniu');

  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: 'Wykresy', exact: true }).click();
  await page.getByRole('button', { name: 'Po zarysowaniu', exact: true }).click();

  const opis = page.getByRole('region', { name: 'Momenty po zarysowaniu ramy' });

  await expect(opis.getByRole('heading')).toHaveText(`${zdanieZmianyMomentow(rama, m)}.`);
  await expect(opis.getByRole('row')).toHaveCount(1 + m.wiersze.length);
  await expect(page.getByRole('img', { name: 'Moment zginający przed zarysowaniem i po nim' })).toBeVisible();
  await bezUwag(page, 'momenty po zarysowaniu');
  expect(await bledyOdstepow(page)).toEqual([]);
  await page.getByRole('button', { name: 'Siły', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Wykresy' })).toBeVisible();
});
