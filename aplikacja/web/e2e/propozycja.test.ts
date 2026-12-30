import { dobierzZbrojenie } from '@strzemie/silnik';
import { policz, procent, sprawdzenie, STARTOWA, wytrzyma, zUzytkowym } from './silnik.ts';
import { expect, odpowiedz, otworzGrupe, test, wpisz, zamknijGrupe } from './zaplecze.ts';

test('belka, która nie spełnia normy, po zastosowaniu propozycji ją spełnia, a cofnięcie wraca do poprzedniej', async ({ page }) => {
  const za_slaba = zUzytkowym(20);
  const { propozycje } = dobierzZbrojenie(za_slaba);
  const wyzsza = propozycje.findIndex((p) => p.projekt.przekroj.h > STARTOWA.przekroj.h);
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Użytkowe, wartość, kN/m' }), '20');
  await expect(odpowiedz(page)).toHaveText('Belka nie spełnia normy, choć by nie pękła');
  await zamknijGrupe(page);
  await page.getByRole('button', { name: 'Zaproponuj zmiany' }).click();
  const okno = page.getByRole('dialog', { name: 'Po tej zmianie belka spełni wszystkie warunki' });
  await expect(okno.getByRole('radio')).toHaveCount(propozycje.length, { timeout: 20_000 });
  await okno.getByRole('radio').nth(wyzsza).check();
  const [przed, po] = [za_slaba, propozycje[wyzsza]!.projekt].map((p) => procent(sprawdzenie(policz(p), 'zginanie').wytezenie));
  await expect(okno.getByRole('row', { name: /^Zginanie/ }).getByRole('cell')).toHaveText([przed!, po!]);
  await okno.getByRole('button', { name: 'Zastosuj' }).click();
  await expect(okno).toBeHidden();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(propozycje[wyzsza]!.projekt));
  await page.getByRole('region', { name: 'Powiadomienia' }).getByRole('button', { name: 'Cofnij' }).click();
  await expect(odpowiedz(page)).toHaveText('Belka nie spełnia normy, choć by nie pękła');
});
