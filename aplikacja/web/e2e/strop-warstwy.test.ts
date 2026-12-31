import type { Page } from '@playwright/test';
import { zTeczka } from '@strzemie/strop';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { expect, otworzWidok, test, wpisz } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const pasek = (page: Page) => page.getByRole('region', { name: 'Rzut stropu', exact: true });

const naglowek = (page: Page) => pasek(page).getByRole('button', { name: /^Warstwy podłogi.*kN\/m²/ });

test('podłoga stropu: jedna liczba zamienia się w warstwy, suma w kN/m² liczy się sama, a cofnięcie wraca do liczby', async ({ page, serwer }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await expect(naglowek(page)).toContainText('0,84\u202fkN/m²');
  await naglowek(page).click();

  const lista = pasek(page).getByRole('list', { name: 'Warstwy podłogi' });

  await lista.getByRole('button', { name: 'Warstwy podłogi', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Żelbet' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Płytki', exact: true }).click();
  await pasek(page).getByRole('button', { name: 'Dodaj: Warstwa' }).click();
  await page.getByRole('menu', { name: 'Dodaj: Warstwa' }).getByRole('menuitem', { name: 'Jastrych', exact: true }).click();
  await wpisz(lista.getByRole('textbox', { name: 'Jastrych, grubość, mm' }), '70');
  await expect(pasek(page)).toContainText('1,68\u202fkN/m²');
  await bezUwag(page, 'warstwy podłogi stropu');
  expect(await bledyOdstepow(page)).toEqual([]);
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();

  const plyta = zTeczka.parse(await serwer.projekt()).elementy.find((e) => e.rodzaj === 'plyta');

  expect(plyta).toMatchObject({ plyta: { obciazenia: [{ dzialanie: 'G', q1: expect.closeTo(1.68, 9), zeStropu: { czesc: 'stale', strop: { warstwy: [{ nazwa: 'Płytki' }, { nazwa: 'Jastrych', grubosc: 70 }] } } }, { q1: 6 }] } });
  await naglowek(page).click();

  for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+z');

  await expect(naglowek(page)).toContainText('0,84\u202fkN/m²');
});

test('w samej płycie stoi ta sama lista warstw, a nie druga', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await expect(naglowek(page)).toBeVisible();
  await otworzWidok(page, '3D');
  await page.getByRole('button', { name: /^Płyta/ }).click();
  await page.getByRole('button', { name: /^Obciążenia/ }).click();
  await page.getByRole('button', { name: /^Warstwy podłogi: / }).click();

  const warstwy = page.getByRole('button', { name: /^Warstwy podłogi.*kN\/m²/ });

  await warstwy.click();
  await page.getByRole('button', { name: 'Dodaj: Warstwa' }).click();
  await page.getByRole('menu', { name: 'Dodaj: Warstwa' }).getByRole('menuitem', { name: 'Jastrych', exact: true }).click();
  await expect(warstwy).toContainText('1,89\u202fkN/m²');
  await bezUwag(page, 'warstwy podłogi w płycie');
  expect(await bledyOdstepow(page)).toEqual([]);
});
