import { porownajPrzekroje, tenSamBeton, zPrzekrojem } from '@strzemie/silnik';
import { pl, STARTOWA, wytrzyma } from './silnik.ts';
import { dane, expect, odpowiedz, otworzGrupe, pokazWPrzekroju, przeciagnij, test, zapisana } from './zaplecze.ts';

test('inny kształt od razu się liczy, a powrót oddaje pierwszy przekrój co do milimetra', async ({ page, serwer }) => {
  const dwuteowa = zPrzekrojem(STARTOWA, tenSamBeton(STARTOWA.przekroj, 'dwuteowy').przekroj);
  await page.goto('/');
  await otworzGrupe(page, 'Kształt');
  await dane(page).getByRole('button', { name: 'Dwuteowy' }).click();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(dwuteowa));
  await expect(dane(page).getByRole('textbox', { name: /^Półka górna/ })).toHaveValue('500');
  expect((await zapisana(page, serwer)).przekroj).toEqual(dwuteowa.przekroj);
  await dane(page).getByRole('button', { name: 'Prostokątny' }).click();
  await expect(dane(page).getByRole('textbox', { name: /^Szerokość b/ })).toHaveValue('300');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  expect((await zapisana(page, serwer)).przekroj).toEqual(STARTOWA.przekroj);
});

test('porównanie kształtów pokazuje liczby silnika, a przyjęty kształt trafia do belki', async ({ page }) => {
  const trapez = tenSamBeton(STARTOWA.przekroj, 'trapezowy').przekroj;
  const [teraz, inny] = porownajPrzekroje(STARTOWA, [STARTOWA.przekroj, trapez]).map((p) => p.liczby!);
  await page.goto('/');
  await otworzGrupe(page, 'Kształt');
  await dane(page).getByRole('button', { name: 'Porównaj kształty' }).click();
  const okno = page.getByRole('dialog');
  await okno.getByRole('button', { name: 'Trapezowy' }).click();
  await expect(okno.getByRole('row', { name: /^Zginanie/ }).getByRole('cell')).toHaveText([pl(teraz!.MRd, 1), pl(inny!.MRd, 1), /%/]);
  await expect(okno.getByRole('row', { name: /^Ugięcie/ }).getByRole('cell')).toHaveText([pl(teraz!.ugiecie, 1), pl(inny!.ugiecie, 1), /%/]);
  await okno.getByRole('button', { name: 'Przyjmij trapezowy' }).click();
  await expect(okno).toBeHidden();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zPrzekrojem(STARTOWA, trapez)));
});

test('chwycony wymiar idzie za myszą i za palcem do końca ruchu', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Kształt');
  const wysokosc = dane(page).getByRole('textbox', { name: /^Wysokość h/ });
  await expect(wysokosc).toHaveValue('500');
  // Uchwyt wysokości jest na górze linii wymiarowej. Rysunek ma ok. 0,24 px na mm, więc 48 px w dół to ok. 200 mm mniej.
  await przeciagnij(page, dane(page).locator('[data-wymiar="h"] circle').last(), 0, 48);
  expect(Number(await wysokosc.inputValue())).toBeLessThan(380);
});

test('naprężenia samego betonu: bez prętów i w dokładnym miejscu, a wybór jest wspólny z punktem', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await page.getByRole('button', { name: 'Siły i pręty' }).click();
  const prety = page.getByRole('table', { name: 'Zbrojenie w tym miejscu' });
  await expect(prety).toBeVisible();
  const zPretami = await page.getByRole('group', { name: /^Rysunek przekroju/ }).textContent();
  await page.getByRole('button', { name: 'Sam beton' }).click();
  await expect(prety).toHaveCount(0);
  await expect(page.getByRole('group', { name: /^Rysunek przekroju.*niezarysowany/ })).toBeVisible();
  expect(await page.getByRole('group', { name: /^Rysunek przekroju/ }).textContent()).not.toBe(zPretami);
  await pokazWPrzekroju(page, 'Naprężenia w punkcie');
  await expect(page.getByRole('button', { name: 'Sam beton' })).toHaveAttribute('aria-pressed', 'true');
});
