import { ile } from './lista.ts';
import { kartki } from './papier.ts';
import { pl, policz, procent, sprawdzenie, STARTOWA } from './silnik.ts';
import { doDruku, expect, test } from './zaplecze.ts';

test('podsumowanie notki mieści się na jednej kartce i ma liczby silnika, a pełna notka drukuje się tak, jak ją widać', async ({ page, browserName }) => {
  const zginanie = sprawdzenie(policz(STARTOWA), 'zginanie');
  await page.goto('/');
  await doDruku(page, 'Notka z obliczeniami');
  const okno = page.getByRole('dialog', { name: 'Notka' });
  const strony = okno.getByRole('article');
  await expect(strony).toHaveCount(1);
  await expect(strony.getByRole('row', { name: /^Zginanie/ }).getByRole('cell')).toHaveText([
    `${pl(zginanie.wartosc, 1)} ≤ ${pl(zginanie.granica, 1)} kNm`, `${pl(zginanie.x!, 2)} m`, procent(zginanie.wytezenie), '',
  ]);
  const A4 = { szerokosc: 210, wysokosc: 297 };
  if (browserName === 'chromium') expect(await kartki(page)).toEqual([A4]);

  await okno.getByRole('button', { name: 'Więcej stron' }).click();
  await page.getByRole('radio', { name: 'Pełny tok obliczeń' }).check();
  await page.keyboard.press('Escape');
  await expect(strony).not.toHaveCount(1);
  const ileKartek = await ile(strony);
  await expect(strony.last()).toContainText(`Strona ${ileKartek} z ${ileKartek}`);
  if (browserName === 'chromium') expect(await kartki(page)).toEqual(Array.from({ length: ileKartek }, () => A4));
});
