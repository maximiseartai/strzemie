import { ileUniesieIstniejaca, type Niewiadoma, type Projekt } from '@strzemie/silnik';
import { pl, policz, procent, sprawdzenie, STARTOWA, zSila } from './silnik.ts';
import { expect, odpowiedz, otworzGrupe, test, wpisz, zapisana, zMenu } from './zaplecze.ts';

/** Ludzie na całej belce, kN/m, w dół do jednego miejsca, żeby zaokrąglenie nie dodało nośności. */
function uniesie(p: Projekt, niewiadome: Niewiadoma[] = []): { ostroznie: number; prawdopodobnie: number } {
  const o = ileUniesieIstniejaca(p, {
    obciazenie: { rodzaj: 'liniowe', odX: 0, doX: p.belka.dlugosc, mimosrod: 0 }, pochodzenie: { rodzaj: 'uzytkowe' }, warunki: 'nosnosc',
  }, niewiadome);
  if (o.ostroznie.rodzaj !== 'uniesie' || o.prawdopodobnie.rodzaj !== 'uniesie') throw new Error('Belka z testu ma jeszcze coś unieść.');
  return { ostroznie: Math.floor(o.ostroznie.wartosc * 10) / 10, prawdopodobnie: Math.floor(o.prawdopodobnie.wartosc * 10) / 10 };
}

test('odpowiedź „ile jeszcze uniesie” wstawiona do belki wyczerpuje jej nośność i nie więcej', async ({ page, serwer }) => {
  const ile = uniesie(STARTOWA).ostroznie;
  await page.goto('/');
  await zMenu(page, 'Ile jeszcze uniesie');
  await expect(odpowiedz(page)).toHaveText(`Uniesie jeszcze ${pl(ile, 1)} kN/m`);
  await expect(page.getByText(`${pl(Math.floor((ile * 1000) / 9.81), 0)} kg na metr belki`)).toBeVisible();
  await page.getByRole('button', { name: 'Wstaw do belki' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma, zapas 0%/);
  const belka = await zapisana(page, serwer);
  expect(belka.obciazenia.at(-1)).toMatchObject({ nazwa: 'Ludzie', rodzaj: 'liniowe', x1: 0, x2: 6, q1: ile, q2: ile });
  const { wytezenie } = sprawdzenie(policz(belka), 'zginanie');
  expect(wytezenie).toBeGreaterThan(0.99);
  expect(wytezenie).toBeLessThanOrEqual(1);
  await odpowiedz(page).getByRole('button').click();
  await expect(page.getByRole('button', { name: `Zginanie ${procent(wytezenie)}` })).toBeVisible();
});

test('istniejąca belka z nieznanym betonem dostaje wynik ostrożny i prawdopodobny', async ({ page }) => {
  const lekka = zSila({ P: 1 });
  const { ostroznie, prawdopodobnie } = uniesie(lekka, ['beton']);
  expect(ostroznie).toBeLessThan(prawdopodobnie);
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '1');
  await zMenu(page, 'Ile jeszcze uniesie');
  await expect(odpowiedz(page)).toHaveText(`Uniesie jeszcze ${pl(uniesie(lekka).ostroznie, 1)} kN/m`);
  await page.getByRole('checkbox', { name: 'Belka już stoi' }).check();
  await page.getByRole('combobox', { name: 'Beton' }).click();
  await page.getByRole('option', { name: 'Nie wiem' }).click();
  await expect(odpowiedz(page)).toHaveText(`Ostrożnie licząc, uniesie ${pl(ostroznie, 1)} kN/m`);
  await expect(page.getByText(`Prawdopodobnie uniesie ${pl(prawdopodobnie, 1)} kN/m, jeśli jest taka jak w danych.`)).toBeVisible();
});
