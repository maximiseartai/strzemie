import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { POLA_MATERIALU, zmienMaterial } from '@strzemie/edycja/material';
import { jestObliczona, wynikRamy } from '../src/uklad/wynik.ts';
import { bezUwag } from './axe.ts';
import { rysunek } from './rysownik.ts';
import { expect, odpowiedz, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const moment = (zmieniony: boolean): string => {
  const u = zbudujZaczatek('rama');
  const wynik = wynikRamy(zmieniony ? zmienMaterial(u, new Set(['CD']), (c) => POLA_MATERIALU[0]!.zmien(c, 5)) : u);

  if (!jestObliczona(wynik)) throw new Error('Rama się nie policzyła.');

  return wynik.naj.M.wartosc.toFixed(1).replace('.', ',');
};

test('własny moduł E rygla zmienia siły tak jak w silniku, a powrót do betonu je oddaje', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('listitem').getByRole('button', { name: /^Rygiel CD/ }).click();

  const rygiel = page.getByRole('region', { name: 'Rygiel CD' });
  const material = rygiel.getByRole('button', { name: /^Materiał/ });

  await expect(rygiel.getByLabel('Moduł E')).toHaveCount(0);
  await material.click();
  await rygiel.getByLabel('Moduł E').fill('5');
  await page.keyboard.press('Enter');

  expect(moment(true)).not.toBe(moment(false));
  await expect(odpowiedz(page)).toContainText(moment(true));
  await expect(material).toHaveAccessibleName('Materiał: E = 5\u202fGPa');
  await bezUwag(page);
  await rygiel.getByRole('button', { name: 'Wróć do betonu' }).click();
  await expect(odpowiedz(page)).toContainText(moment(false));
  await expect(material).toHaveAccessibleName('Materiał: C30/37');
});
