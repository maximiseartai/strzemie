import { STARTOWA, wytrzyma } from './silnik.ts';
import { expect, odpowiedz, test, zapisana } from './zaplecze.ts';

test('całą belkę da się wpisać, przesunąć obciążenie i cofnąć samą klawiaturą', async ({ page, serwer }) => {
  await page.goto('/');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  const wpisane = async (...wartosci: string[]) => {
    for (const w of wartosci) {
      if (w) await page.keyboard.type(w);
      await page.keyboard.press('Enter');
    }
  };
  await page.keyboard.press('b');
  await expect(page.getByRole('textbox', { name: /^Długość/ })).toBeFocused();
  await wpisane('7', '0', '7');
  await expect(page.getByRole('textbox', { name: /^Szerokość b/ })).toBeFocused();
  await wpisane('30x60');
  await expect(page.getByRole('combobox', { name: 'Beton' })).toBeFocused();
  // Trzy listy materiałów zostają bez zmian.
  await wpisane('', '', '');
  await expect(page.getByRole('textbox', { name: 'Dół, liczba prętów' })).toBeFocused();
  await wpisane('5fi20', '2fi12', '8co125', '8co250', '8co125', '30', '9', '11', '20');
  await page.keyboard.press('p');
  await expect(page.getByRole('textbox', { name: /^Szerokość b/ })).toBeFocused();

  const belka = await zapisana(page, serwer);
  expect(belka.belka).toMatchObject({ dlugosc: 7, podpory: [{ x: 0 }, { x: 7 }] });
  expect(belka.przekroj).toEqual({ ksztalt: 'prostokat', b: 300, h: 600 });
  expect(belka.zbrojenie).toMatchObject({
    otulina: 30, prety: [{ liczba: 5, srednica: 20 }, { liczba: 2, srednica: 12 }],
    strzemiona: [{ srednica: 8, rozstaw: 125 }, { srednica: 8, rozstaw: 250 }, { srednica: 8, rozstaw: 125 }],
  });
  expect(belka.obciazenia).toMatchObject([{ q1: 9, q2: 9, x2: 7 }, { q1: 11, q2: 11, x2: 7 }, { P: 20, x: 2 }]);
  await expect(odpowiedz(page)).toHaveText(wytrzyma(belka));

  const sila = page.getByRole('slider', { name: 'Słup na belce, położenie' });
  for (let i = 0; i < 60 && !(await sila.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(sila).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(sila).toHaveAttribute('aria-valuenow', '2.55');
  const przesunieta = { ...belka, obciazenia: belka.obciazenia.map((o) => (o.id === 'P-1' ? { ...o, x: 2.55 } : o)) };
  await expect(odpowiedz(page)).toHaveText(wytrzyma(przesunieta));
  await page.keyboard.press('Delete');
  await expect(sila).toBeHidden();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(sila).toHaveAttribute('aria-valuenow', '2.55');
});
