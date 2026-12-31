/** Reakcje i siły wewnętrzne: przekrój prowadzony po ramie, wzory w przedziałach i reakcje z równowagi. Oczekiwane liczby liczy pakiet, a jego sprawdza Python. */
import type { Page } from '@playwright/test';
import { czteryCyfry, odPrzyczyn, PRZYCZYNY, reakcjePodpor, silyWPretach, wedlugPrzyczyn } from '@strzemie/metody';
import { policzUklad } from '@strzemie/uklady';
import { PRZYKLADY } from '../src/przemieszczenia/zadania.ts';
import { expect, przeciagnij, test, zMenu } from './zaplecze.ts';

const wybierz = async (page: Page, lista: string, opcja: string): Promise<void> => {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
};
async function otworz(page: Page, uklad: string): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  await wybierz(page, 'Układ', uklad);
  await wybierz(page, 'Metoda', 'Reakcje i siły wewnętrzne');
}
const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);
function policz(id: keyof typeof PRZYKLADY) {
  const wynik = policzUklad(wedlugPrzyczyn(PRZYKLADY[id].uklad()));
  if (!wynik.ok) throw new Error('przykład ma stać');
  return odPrzyczyn(wynik, PRZYCZYNY);
}

test('rama z przegubem: wzory każdego pręta, a przekrój idzie za ręką i za kliknięciem przedziału', async ({ page }) => {
  await otworz(page, 'Rama z przegubem');
  const prety = silyWPretach(policz('ramaPrzegub'));
  const naj = Math.max(...prety.flatMap((q) => q.przedzialy.flatMap((p) => p.punkty.map((t) => Math.abs(t.M)))));
  await expect(page.getByRole('region', { name: 'Odpowiedź' }).getByRole('heading')).toContainText(`Największy moment ${czteryCyfry(naj)}\u202fkNm`);
  for (const q of prety) {
    const pret = krok(page, 'przedzialy').getByRole('region', { name: `Pręt ${q.pret}`, exact: true });
    await expect(pret.getByRole('table')).toHaveCount(q.przedzialy.length);
    // Ostatni wiersz pręta to siły na jego drugim końcu.
    await expect(pret.getByRole('row').last().getByRole('cell').last()).toHaveText(czteryCyfry(Math.abs(q.przedzialy.at(-1)!.punkty.at(-1)!.M) < 1e-6 ? 0 : q.przedzialy.at(-1)!.punkty.at(-1)!.M));
  }
  const przekroj = page.getByRole('slider', { name: 'Przekrój' });
  await krok(page, 'przedzialy').getByRole('region', { name: 'Pręt AB', exact: true }).getByRole('button', { name: /≤ x ≤/ }).click();
  await expect(przekroj).toHaveAttribute('aria-valuetext', /^pręt AB/);
  const przed = await przekroj.getAttribute('aria-valuetext');
  // Na telefonie rysunek jest wtedy nad ekranem.
  await przekroj.scrollIntoViewIfNeeded();
  await przeciagnij(page, przekroj.locator('circle').last(), 8, -30);
  await expect(przekroj).not.toHaveAttribute('aria-valuetext', przed!);
  await przekroj.press('End');
  await expect(przekroj).toHaveAttribute('aria-valuetext', /^pręt EC/);
  // Od drugiego końca zmienia się tylko x, a siły zostają.
  await page.getByRole('button', { name: 'Licz od E' }).or(page.getByRole('button', { name: 'Licz od C' })).click();
  await expect(krok(page, 'przedzialy').getByRole('heading', { name: 'Pręt EC, x od C' })).toBeVisible();
});

test('reakcje z równowagi: cztery równania i cztery liczby', async ({ page }) => {
  await otworz(page, 'Rama z przegubem');
  await krok(page, 'reakcje').locator('h3 button').click();
  await expect(krok(page, 'reakcje').getByRole('listitem')).toHaveCount(4);
  for (const q of reakcjePodpor(policz('ramaPrzegub'))) await expect(krok(page, 'reakcje').getByRole('listitem').filter({ hasText: czteryCyfry(q.wartosc).replace('\u2212', '') }).first()).toBeVisible();
  await krok(page, 'wezly').locator('h3 button').click();
  await krok(page, 'wezly').getByRole('button', { name: 'Węzeł C' }).click();
  await expect(krok(page, 'wezly').getByRole('listitem')).toHaveCount(3);
});

test('kratownica ma metodę węzłów, a belka i rama niewyznaczalna reakcje z odpowiedzią, skąd są', async ({ page }) => {
  await otworz(page, 'Kratownica');
  await expect(page.getByRole('region', { name: 'Odpowiedź' }).getByRole('heading')).toHaveText(/^Największa siła 50\skN rozciąga pręt D2$/);
  await krok(page, 'metodaWezlow').getByRole('button', { name: 'Węzeł 5' }).click();
  await expect(krok(page, 'metodaWezlow').getByRole('listitem')).toHaveCount(2);
  await wybierz(page, 'Układ', 'Belka na trzech podporach');
  await krok(page, 'reakcje').locator('h3 button').click();
  await expect(krok(page, 'reakcje')).toContainText('Sama równowaga nie wystarcza');
  await expect(page.getByRole('slider', { name: 'Przekrój' })).toBeVisible();
});

test('metoda sił w układzie wyznaczalnym prowadzi do reakcji i sił', async ({ page }) => {
  await otworz(page, 'Rama z przegubem');
  await wybierz(page, 'Metoda', 'Metoda sił');
  await page.getByRole('button', { name: 'Pokaż reakcje i siły' }).click();
  await expect(krok(page, 'przedzialy')).toBeVisible();
});
