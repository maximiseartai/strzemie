import { bezUwag } from './axe.ts';
import { jestObok } from './lista.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { rysunek } from './rysownik.ts';
import { expect, test, wpisz } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

test('nośność graniczna ramy: nazwany mechanizm, tyle kółek co przegubów, a słabszy rygiel zmniejsza mnożnik', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: 'Wykresy', exact: true }).click();
  await page.getByRole('button', { name: 'Nośność graniczna', exact: true }).click();

  const opis = page.getByRole('region', { name: 'Nośność graniczna ramy' });
  const zdanie = opis.getByRole('heading').first();
  const mnoznik = async (): Promise<number> => Number(/wzrosną ([\d,]+)/.exec((await zdanie.textContent()) ?? '')?.[1]?.replace(',', '.'));

  await expect(opis).toContainText('Mechanizm belkowy: łamie się rygiel CD');
  await expect(opis.getByRole('row')).toHaveCount(1 + 3);
  expect((await page.locator('[data-przeguby]').getAttribute('d'))!.split('M')).toHaveLength(1 + 3);

  const przed = await mnoznik();

  await wpisz(opis.getByRole('textbox', { name: /^Moment, 300 × 700\smm, kNm$/ }), '200');
  await expect.poll(mnoznik).toBeLessThan(przed);
  await expect(opis).toContainText('wpisany');

  const zatrzymaj = opis.getByRole('button', { name: 'Zatrzymaj ruch' });

  if (await jestObok(opis, zatrzymaj)) await zatrzymaj.click();
  await bezUwag(page, 'nośność graniczna ramy');
  expect(await bledyOdstepow(page)).toEqual([]);
});
