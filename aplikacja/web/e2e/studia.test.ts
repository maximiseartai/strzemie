/** To, co oddaje się na zajęciach: reakcje z równowagi, wzory w przedziałach i wymiarowanie. Oczekiwane liczby są policzone tutaj, na kartce. */
import type { Page } from '@playwright/test';
import { dane, expect, otworzGrupe, otworzWidok, test, zamknijGrupe } from './zaplecze.ts';

/** Belka startowa: 6 m, ciężar własny 0,3·0,5·25, warstwy 8, użytkowe 10 kN/m i 30 kN w x = 2 m. */
const [L, q, P, a] = [6, 0.3 * 0.5 * 25 + 8 + 10, 30, 2];
const RA = (q * L) / 2 + (P * (L - a)) / L;
const RB = q * L + P - RA;
const pl = (v: number, miejsca: number) => v.toFixed(miejsca).replace('.', ',').replace('-', '−');

async function rozwin(page: Page, nazwa: string): Promise<void> {
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('button', { name: nazwa }).click();
}
const krok = (page: Page, nazwa: string) => page.getByRole('listitem').filter({ has: page.getByRole('button', { name: nazwa, exact: true }) });

test('reakcje z równań równowagi, a sens każdej litery w dymku', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Układ i reakcje');
  await expect(krok(page, 'Statycznie wyznaczalna').getByRole('strong')).toHaveText('0');
  await expect(krok(page, 'Reakcja A').getByRole('strong')).toHaveText(`${pl(RA, 2)} kN`);
  await expect(krok(page, 'Reakcja B').getByRole('strong')).toHaveText(`${pl(RB, 2)} kN`);
  await expect(krok(page, 'Suma sił w pionie').getByRole('strong')).toHaveText('0 kN');
  await page.getByRole('button', { name: 'Reakcja A', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Reakcja A' })).toContainText('podpiera belkę');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Krok po kroku' }).click();
  await expect(page.getByText('Krok 1 z 4')).toBeVisible();
});

test('belka niewyznaczalna mówi, jaką metodą liczy program, i pokazuje, że równowaga się zgadza', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Długość i podpory');
  await page.getByRole('button', { name: /^Podpora A/ }).click();
  await dane(page).getByRole('combobox', { name: 'Rodzaj podpory' }).click();
  await page.getByRole('option', { name: /^Utwierdzenie\s*Trzyma/ }).click();
  await zamknijGrupe(page);
  await rozwin(page, 'Układ i reakcje');
  await expect(krok(page, 'Statycznie niewyznaczalna, 1 raz').getByRole('strong')).toHaveText('1');
  await expect(page.getByText('równaniem trzech momentów')).toBeVisible();
  for (const nazwa of ['Suma sił w pionie', 'Suma momentów']) await expect(krok(page, nazwa).getByRole('strong')).toHaveText(/^0\skNm?$/);
});

test('wzory w przedziałach z zerem siły poprzecznej i największym momentem', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Siły w przedziałach');
  const drugi = page.getByRole('listitem').filter({ hasText: '2,00 ≤ x ≤ 6,00 m' });
  const V2 = RA - q * a - P;
  await expect(drugi.getByRole('math').first()).toContainText(`${pl(V2, 2)}−${pl(q, 2)}⋅(x−2)`);
  const x0 = a + V2 / q;
  const M = RA * x0 - (q * x0 ** 2) / 2 - P * (x0 - a);
  await expect(drugi.getByRole('row', { name: /ekstremum/ })).toHaveText(new RegExp(`^${pl(x0, 2)}.*0,0${pl(M, 1)}$`));
});

test('wymiarowanie od momentu do prętów, a przy innym kształcie jedno zdanie dlaczego nie', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Wymiarowanie na zginanie');
  const liczba = async (nazwa: string) => Number((await krok(page, nazwa).getByRole('strong').textContent())!.replace(',', '.').replace(/[^\d.]/g, ''));
  const mu = await liczba('Mi, względny moment');
  const ksi = 1 - Math.sqrt(1 - 2 * mu);
  expect(await liczba('Ksi, względna wysokość strefy ściskanej')).toBeCloseTo(ksi, 3);
  // C30/37 z γ_C = 1,4, d = 457 mm, stal 500 MPa.
  const As = (ksi * 300 * 457 * (30 / 1.4)) / (500 / 1.15) / 100;
  expect(await liczba('Potrzebne pręty rozciągane')).toBeCloseTo(As, 1);
  await expect(page.getByText(`Wystarczy ${Math.ceil(As / Math.PI)} ⌀ 20`)).toBeVisible();
  await otworzWidok(page, '3D');
  await otworzGrupe(page, 'Kształt');
  await dane(page).getByRole('button', { name: 'Trapezowy' }).click();
  await zamknijGrupe(page);
  await rozwin(page, 'Wymiarowanie na zginanie');
  await expect(page.getByText('Te wzory są dla prostokąta i teownika')).toBeVisible();
});
