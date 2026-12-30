import { sladObliczen } from '@strzemie/silnik';
import { pl, policz, procent, sprawdzenie, STARTOWA } from './silnik.ts';
import { expect, odpowiedz, test } from './zaplecze.ts';

test('warunek z odpowiedzi prowadzi do obliczeń ze wzorem, podstawieniem i wynikiem każdego kroku', async ({ page }) => {
  const wynik = policz(STARTOWA);
  const zginanie = sprawdzenie(wynik, 'zginanie');
  const slad = sladObliczen(wynik, 'zginanie');
  await page.goto('/');
  await odpowiedz(page).getByRole('button').click();
  await page.getByRole('button', { name: `Zginanie ${procent(zginanie.wytezenie)}` }).click();
  const naglowek = page.getByRole('button', { name: `Zginanie ${pl(zginanie.wartosc, 1)} ≤ ${pl(zginanie.granica, 1)} kNm` });
  await expect(naglowek).toHaveAttribute('aria-expanded', 'true');
  const kroki = page.getByRole('region', { name: /^Zginanie/ }).getByRole('listitem');
  await expect(kroki).toHaveCount(slad.length);

  const nosnosc = slad.findIndex((k) => k.symbol === 'M_{Rd}');
  const [wzor, podstawienie] = [kroki.nth(nosnosc).getByRole('math').nth(0), kroki.nth(nosnosc).getByRole('math').nth(1)];
  await expect(wzor).toContainText('F');
  // Siła w prętach razy ramię: 4 pręty 20 mm ze stali B500SP i ramię z poprzedniego kroku.
  await expect(podstawienie).toContainText(pl((4 * Math.PI * 10 ** 2 * (500 / 1.15)) / 1000, 1));
  await expect(kroki.nth(nosnosc).getByRole('strong')).toHaveText(`${pl(zginanie.granica, 1)} kNm`);

  await page.getByRole('button', { name: 'Krok po kroku' }).click();
  await expect(page.getByText(`Krok 1 z ${slad.length}`)).toBeVisible();
  await page.getByRole('button', { name: 'Odsłoń wynik' }).click();
  await expect(page.getByText(`Krok 2 z ${slad.length}`)).toBeVisible();
});
