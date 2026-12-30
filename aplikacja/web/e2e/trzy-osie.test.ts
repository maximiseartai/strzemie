/** Obciążenie, które działa też w bok: od wyboru kierunku przez bryłę po wykres z góry. */
import type { Obciazenie, Projekt } from '@strzemie/silnik';
import { policz, STARTOWA, szczyt } from './silnik.ts';
import { dane, expect, otworzGrupe, otworzWidok, przeciagnij, test, wpisz, wykres, zapisana } from './zaplecze.ts';

/** Belka startowa z siłą dodaną z menu: w środku belki, 30 kN. */
const zSilaPodKatem = (kat: number): Projekt => ({
  ...STARTOWA, obciazenia: [...STARTOWA.obciazenia, { id: 'sila-1', nazwa: 'Siła 1', dzialanie: 'A', rodzaj: 'sila', x: 3, P: 30, mimosrod: 0, kat } satisfies Obciazenie],
});

test('siła pod kątem ma na wykresie z góry moment w bok równy silnikowi, a z boku moment w pionie', async ({ page, serwer }) => {
  await page.goto('/');
  await otworzWidok(page, 'Wykresy');
  await expect(page.getByRole('group', { name: 'Skąd patrzymy na belkę' })).toBeHidden();
  await otworzWidok(page, '3D');
  await otworzGrupe(page, 'Obciążenia');
  await page.getByRole('button', { name: 'Dodaj: Obciążenie' }).click();
  await page.getByRole('menuitem', { name: 'Siła', exact: true }).click();
  await wpisz(page.getByRole('textbox', { name: 'Siła 1, wartość, kN' }), '30');
  await expect(dane(page).getByRole('textbox', { name: 'Kąt od pionu' })).toBeHidden();
  await dane(page).getByRole('combobox', { name: 'Kierunek' }).click();
  await page.getByRole('option', { name: 'Pod kątem' }).click();
  await expect(dane(page).getByRole('textbox', { name: 'Kąt od pionu' })).toHaveValue('30');
  const belka = zSilaPodKatem(30);
  expect((await zapisana(page, serwer)).obciazenia).toEqual(belka.obciazenia);

  await otworzWidok(page, 'Wykresy');
  const { analiza } = policz(belka);
  const { sily, bok } = analiza.stany.teraz;
  await expect(wykres(page, 'Moment zginający')).toHaveAccessibleName(new RegExp(szczyt(analiza, sily.M, 'kNm')));
  await page.getByRole('button', { name: 'Z góry' }).click();
  await expect(wykres(page, 'Moment zginający')).toHaveAccessibleName(new RegExp(szczyt(analiza, sily.bok!.M, 'kNm')));
  await expect(wykres(page, 'Siła poprzeczna')).toHaveAccessibleName(new RegExp(szczyt(analiza, sily.bok!.V, 'kN')));
  await expect(wykres(page, 'Ugięcie w bok')).toHaveAccessibleName(new RegExp(szczyt(analiza, bok!.ugiecie, 'mm')));
});

test('uchwyt na bryle obraca siłę, a cofnięcie jednym krokiem oddaje siłę w dół', async ({ page, serwer }) => {
  await page.goto('/');
  await page.getByRole('slider', { name: 'Słup na belce, położenie' }).focus();
  const uchwyt = page.getByRole('slider', { name: 'Słup na belce, kąt od pionu' });
  await expect(uchwyt).toHaveAttribute('aria-valuenow', '0');
  await przeciagnij(page, uchwyt, 40, 14);
  const kat = Number(await uchwyt.getAttribute('aria-valuenow'));
  expect(kat % 5).toBe(0);
  expect(kat).toBeGreaterThan(0);
  expect((await zapisana(page, serwer)).obciazenia.at(-1)).toMatchObject({ id: 'P-1', kat });
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(uchwyt).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByRole('button', { name: /^Cofnij/ })).toBeDisabled();
  await uchwyt.press('End');
  await expect(uchwyt).toHaveAttribute('aria-valuenow', '90');
});
