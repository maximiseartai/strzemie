/** Przemieszczenia i metoda sił: cała droga na belce i na ramie, myszą, palcem i z klawiatury. Oczekiwane liczby liczy ten sam pakiet, a jego sprawdza Python. */
import type { Locator, Page } from '@playwright/test';
import { czteryCyfry, metodaSil, przygotujPrzemieszczenie, rownania, ruchPunktu, wspolczynnik } from '@strzemie/metody';
import { PRZYKLADY } from '../src/przemieszczenia/zadania.ts';
import { expect, przeciagnij, test, zMenu } from './zaplecze.ts';

const tekst = (v: number) => czteryCyfry(v);

async function otworz(page: Page, uklad?: string, metoda?: 'Metoda sił'): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Przemieszczenia i metoda sił');
  if (uklad) await wybierz(page, 'Układ', uklad);
  if (metoda) await page.getByRole('button', { name: metoda, exact: true }).click();
}
async function wybierz(page: Page, lista: string, opcja: string): Promise<void> {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
}
const odpowiedz = (page: Page) => page.getByRole('region', { name: 'Odpowiedź' });
const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);
const otworzKrok = async (page: Page, id: string) => {
  const naglowek = krok(page, id).locator('h3 button');
  if ((await naglowek.getAttribute('aria-expanded')) !== 'true') await naglowek.click();
  await expect(naglowek).toHaveAttribute('aria-expanded', 'true');
};
/** Uchwyt siły X jest ostatnim kółkiem w swojej grupie. */
const uchwyt = (sila: Locator) => sila.locator('circle').last();

test('belka z programu: punkt idzie po belce, a składowe i kroki zmieniają się razem z nim', async ({ page }) => {
  await otworz(page);
  const punkt = page.getByRole('slider', { name: 'Punkt na konstrukcji' });
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/^Punkt K przesunie się o [\d,]+\smm w dół$/);
  const przed = await odpowiedz(page).getByRole('heading').textContent();
  await punkt.press('Home');
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/^Punkt A nie ruszy się, 0\smm/);
  for (let i = 0; i < 4; i++) await punkt.press('Shift+ArrowRight');
  await expect(punkt).toHaveAttribute('aria-valuenow', '2');
  await expect(odpowiedz(page).getByRole('heading')).not.toHaveText(przed!);
  await przeciagnij(page, punkt.locator('circle').last(), 40, 0);
  await expect(punkt).not.toHaveAttribute('aria-valuenow', '2');
});

test('rama: tabela z formularza, podział na figury bez zmiany sumy i wskazana figura na obu wykresach', async ({ page }) => {
  await otworz(page, 'Rama z przegubem');
  const z = przygotujPrzemieszczenie(PRZYKLADY.ramaPrzegub.uklad(), { wezel: 'B' });
  if (!z.ok) throw new Error('rama ma stać');
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(`Punkt B przesunie się o ${tekst(1000 * ruchPunktu(z, ['sily'], 'poziomo'))} mm w prawo`.replace(' mm', '\u202fmm'));
  const suma = krok(page, 'mnozenie').locator('tfoot b');
  const przed = await suma.textContent();
  const wiersze = krok(page, 'mnozenie').locator('tbody tr');
  const ile = await wiersze.count();
  await page.getByRole('button', { name: 'Podziel inaczej' }).click();
  await expect(wiersze).not.toHaveCount(ile);
  const podzial = page.getByRole('slider', { name: 'Miejsce podziału na figury' });
  const pole = await wiersze.first().textContent();
  for (let i = 0; i < 3; i++) await podzial.press('ArrowRight');
  await expect(wiersze.first()).not.toHaveText(pole!);
  await expect(suma).toHaveText(przed!);
  await wiersze.first().getByRole('button').focus();
  await expect(krok(page, 'mnozenie').locator('[data-czynna]').first()).toBeAttached();
  // Klik w inną składową w tabeli rozpisuje właśnie ją.
  await otworzKrok(page, 'wynik');
  await krok(page, 'wynik').getByRole('button', { name: `${tekst(1000 * ruchPunktu(z, ['sily'], 'pionowo'))}\u202fmm` }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/w dół$/);
});

test('trzy przyczyny osobno i razem', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem');
  const dane = page.getByRole('region', { name: 'Dane zadania' });
  await dane.getByRole('button', { name: /^Temperatura/ }).click();
  await page.getByRole('button', { name: 'Dodaj: Temperatura' }).click();
  await dane.getByRole('button', { name: /^Osiadanie podpór/ }).click();
  await wybierz(page, 'Podpora', 'Podpora C');
  const wDol = page.getByRole('textbox', { name: 'W dół, mm' });
  await wDol.fill('12');
  await wDol.press('Enter');
  await otworzKrok(page, 'wynik');
  await expect(krok(page, 'wynik').getByRole('row')).toHaveCount(5);
  await page.getByRole('button', { name: 'Osiadanie', exact: true }).click();
  await otworzKrok(page, 'pozostale');
  await expect(krok(page, 'pozostale').getByRole('row')).toHaveCount(2);
  // Cofanie oddaje dane zadania, a nie belkę.
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByRole('button', { name: 'Osiadanie', exact: true })).toHaveCount(0);
});

test('metoda sił na ramie: zdjęta podpora, ciągnięte X i zamknięta szczelina', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem', 'Metoda sił');
  const m = metodaSil(PRZYKLADY.rama.uklad(), [{ co: 'podpora', wezel: 'C', ruch: 'y' }])!;
  const X = rownania(m, ['sily']).X[0]!;
  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Statycznie niewyznaczalny 1 raz');
  await expect(krok(page, 'nalozenie')).toContainText('najpierw układ podstawowy');
  const wiez = page.getByRole('button', { name: 'Zdejmij więź pionową w C' });
  await wiez.click();
  await expect(wiez).toHaveAttribute('aria-pressed', 'true');
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/^Szczelina [\d,]+\u202fmm$/);

  const sila = page.getByRole('slider', { name: /^Siła X1/ });
  await przeciagnij(page, uchwyt(sila), 0, -30);
  const wReku = Number(await sila.getAttribute('aria-valuenow'));
  expect(wReku).toBeGreaterThan(0.2 * X);
  expect(wReku).toBeLessThan(0.8 * X);
  // Ręka i koniec rygla idą razem, więc druga taka sama droga dokłada tyle samo siły.
  await przeciagnij(page, uchwyt(sila), 0, -15);
  expect(Number(await sila.getAttribute('aria-valuenow'))).toBeCloseTo(1.5 * wReku, 0);
  await sila.press('End');
  await expect(sila).toHaveAttribute('aria-valuetext', `X₁ = ${tekst(X)}\u202fkN, szczelina zamknięta`);
  await expect(odpowiedz(page).getByRole('heading')).toContainText('Szczelina zamknięta');

  await page.getByRole('button', { name: 'Pokaż wykresy końcowe' }).click();
  await expect(krok(page, 'nalozenie').locator('h3 button')).toHaveAttribute('aria-expanded', 'true');
  await expect(krok(page, 'nalozenie').getByRole('group', { name: 'Wykres M po nałożeniu' })).toBeVisible();
  await otworzKrok(page, 'kontrola');
  await expect(krok(page, 'kontrola')).toContainText('Do 1% największego składnika to zaokrąglenie');
});

test('metoda sił na belce: przeguby nad podporami, dwa kąty i jedno zamknięcie', async ({ page }) => {
  await otworz(page, 'Belka na trzech podporach', 'Metoda sił');
  await page.getByRole('group', { name: 'Układy podstawowe' }).getByRole('button', { name: 'Bez więzi: M A i M B' }).click();
  const m = metodaSil(PRZYKLADY.belka.uklad(), [{ co: 'podpora', wezel: 'A', ruch: 'wokolZ' }, { co: 'koniec', pret: 'AB', koniec: 'do', ruch: 'obrot' }])!;
  await expect(page.getByRole('slider', { name: /^Siła X2/ })).toHaveAttribute('aria-valuetext', /kąt/);
  await otworzKrok(page, 'wspolczynniki');
  await expect(krok(page, 'wspolczynniki').getByRole('group', { name: 'Współczynnik do rozpisania' }).getByRole('button').first()).toContainText(tekst(wspolczynnik(m, 0, 0) * m.EI));
  await page.getByRole('button', { name: 'Zamknij szczeliny' }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Szczeliny zamknięte');
  const { X } = rownania(m, ['sily']);
  for (const [i, x] of X.entries()) await expect(page.getByRole('slider', { name: new RegExp(`^Siła X${i + 1}`) })).toHaveAttribute('aria-valuetext', new RegExp(`= ${tekst(x)}\u202fkNm`));
});

test('zdjęta więź konieczna puszcza układ w ruch, a przycisk ją oddaje', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem', 'Metoda sił');
  await page.getByRole('button', { name: 'Zdejmij więź pionową w C' }).click();
  await page.getByRole('button', { name: 'Zdejmij więź, która trzyma obrót, w A' }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Układ się rusza');
  const ruch = page.locator('[data-mechanizm]');
  const klatka = await ruch.getAttribute('d');
  await expect.poll(() => ruch.getAttribute('d')).not.toBe(klatka);
  await page.getByRole('button', { name: 'Wstaw ją z powrotem' }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/^Szczelina/);
});

test('krok po kroku: następny krok jest zakryty, a własny wynik dostaje ocenę', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem', 'Metoda sił');
  await page.getByRole('group', { name: 'Układy podstawowe' }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Krok po kroku' }).click();
  await expect(krok(page, 'rownania')).toContainText('zakryty');
  const moj = page.getByRole('textbox', { name: 'Twój wynik' });
  await moj.fill('2');
  await page.getByRole('button', { name: 'Sprawdź' }).click();
  await expect(krok(page, 'stopien').getByRole('status')).toHaveText(/Wychodzi co innego/);
  await moj.fill('1');
  await page.getByRole('button', { name: 'Sprawdź' }).click();
  await expect(krok(page, 'stopien').getByRole('status')).toHaveText(/^Zgadza się/);
  await page.getByRole('button', { name: 'Odsłoń' }).click();
  await expect(krok(page, 'stopien')).toContainText('utwierdzenia');
  await expect(krok(page, 'podstawowy').getByRole('button', { name: 'Odsłoń' })).toBeVisible();
});

test('kratownica: siły w prętach, tabela prętów i dobór rury', async ({ page }) => {
  await otworz(page, 'Kratownica');
  await expect(krok(page, 'mnozenie').getByRole('columnheader', { name: 'Pręt' })).toBeVisible();
  await page.getByRole('region', { name: 'Dane zadania' }).getByRole('button', { name: /^Sztywność/ }).click();
  await page.getByRole('button', { name: 'Dobierz profil' }).click();
  await expect(page.getByText(/^RK .* we wszystkich prętach/)).toBeVisible();
});

test('zapis z innej uczelni zmienia litery, a nie liczby', async ({ page }) => {
  await otworz(page, 'Belka na trzech podporach', 'Metoda sił');
  await expect(krok(page, 'stopien')).toContainText('SSN');
  await wybierz(page, 'Oznaczenia z uczelni', 'Wrocław');
  await expect(krok(page, 'stopien')).not.toContainText('SSN');
  await expect(page.getByRole('button', { name: 'V', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
