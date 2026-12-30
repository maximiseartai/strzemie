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
  // Przed wykorzystaniem stoi jeszcze pięć wielkości ze studiów: ρ_l, x_eff, ξ_eff, ξ_eff,lim i ζ_eff.
  const ile = slad.length + 5;
  await expect(kroki).toHaveCount(ile);
  await expect(kroki.filter({ hasText: 'litera ksi' }).getByRole('strong')).toHaveText('0,1860');

  const nosnosc = slad.findIndex((k) => k.symbol === 'M_{Rd}');
  const [wzor, podstawienie] = [kroki.nth(nosnosc).getByRole('math').nth(0), kroki.nth(nosnosc).getByRole('math').nth(1)];
  await expect(wzor).toContainText('F');
  // Siła w prętach razy ramię: 4 pręty 20 mm ze stali B500SP i ramię z poprzedniego kroku.
  await expect(podstawienie).toContainText(pl((4 * Math.PI * 10 ** 2 * (500 / 1.15)) / 1000, 1));
  await expect(kroki.nth(nosnosc).getByRole('strong')).toHaveText(`${pl(zginanie.granica, 1)} kNm`);

  await page.getByRole('button', { name: 'Krok po kroku' }).click();
  await expect(page.getByText(`Krok 1 z ${ile}`)).toBeVisible();
  await page.getByRole('button', { name: 'Odsłoń wynik' }).click();
  await expect(page.getByText(`Krok 2 z ${ile}`)).toBeVisible();
});

test('przekrój i rdzeń: od wymiarów do wierzchołków, także dla prostokąta z zadania', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Obliczenia' }).click();
  await page.getByRole('button', { name: 'Przekrój i rdzeń' }).click();
  // 30 × 50 cm: I_y = 30·50³/12, a rdzeń sięga h/6 w pionie i b/6 w bok.
  const krok = (opis: RegExp) => page.getByRole('listitem').filter({ hasText: opis }).getByRole('strong');
  await expect(krok(/^Moment bezwładności przy zginaniu w pionie/)).toHaveText(/^312\s500\scm⁴$/);
  await expect(krok(/^Wierzchołek rdzenia/)).toHaveText([/^8,333\scm$/, /^5\scm$/, /^8,333\scm$/]);
});
