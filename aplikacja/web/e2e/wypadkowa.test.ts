import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { expect, odpowiedz, przeciagnij, test, zMenu } from './zaplecze.ts';

const grupa = async (page: Page, nazwa: string): Promise<void> => {
  const naglowek = page.getByRole('region', { name: 'Dane układu sił' }).getByRole('button', { name: new RegExp(`^${nazwa}`) });

  if ((await naglowek.getAttribute('aria-expanded')) !== 'true') await naglowek.click();
};

async function wpisz(page: Page, czyja: string, pola: Readonly<Record<string, string>>): Promise<void> {
  await grupa(page, czyja);

  for (const [pole, wartosc] of Object.entries(pola)) {
    await page.getByRole('textbox', { name: `${czyja}, ${pole}` }).fill(wartosc);
    await page.keyboard.press('Enter');
  }
}

const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);

test('dwie siły 3 i 4 kN: wypadkowa 5 kN, ramię, sposób wykreślny i błąd odczytu z kartki', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  await page.getByRole('combobox', { name: 'Metoda', exact: true }).click();
  await page.getByRole('option', { name: 'Wypadkowa układu sił', exact: true }).click();
  await expect(odpowiedz(page)).toHaveText(/^Wypadkowa /);
  await bezUwag(page, 'wypadkowa, na początku');

  for (const zbedna of ['P₄', 'P₃']) {
    await grupa(page, zbedna);
    await page.getByRole('button', { name: `Usuń ${zbedna}` }).click();
  }

  await wpisz(page, 'P₁', { Wartość: '3', 'Kąt α': '0', 'Miejsce x': '2', 'Miejsce y': '0' });
  await wpisz(page, 'P₂', { Wartość: '4', 'Kąt α': '90', 'Miejsce x': '2', 'Miejsce y': '0' });
  await wpisz(page, 'Punkt A', { 'Miejsce x': '0', 'Miejsce y': '0' });
  await expect(odpowiedz(page)).toHaveText('Wypadkowa 5 kN');
  await expect(page.getByRole('region', { name: 'Odpowiedź' })).toContainText('w prawo i w górę, pod kątem 53,13° do poziomu. Jej prosta mija punkt A o 1,6 m i kręci wokół niego przeciwnie do zegara.');

  const uchwytA = page.getByRole('group', { name: /^Układ 2 sił/ }).locator('[data-uchwyt="punkt"]').last();
  await przeciagnij(page, uchwytA, 60, 0);
  await expect(page.getByRole('region', { name: 'Odpowiedź' })).not.toContainText('o 1,6 m');
  await expect(odpowiedz(page)).toHaveText('Wypadkowa 5 kN');
  await wpisz(page, 'Punkt A', { 'Miejsce x': '0', 'Miejsce y': '0' });

  await krok(page, 'wykreslnie').locator('h3 button').click();
  await expect(krok(page, 'wykreslnie').getByRole('img', { name: 'Wielobok sił, bok zamykający to wypadkowa 5 kN' })).toBeVisible();
  await krok(page, 'bladRysunku').locator('h3 button').click();
  await krok(page, 'bladRysunku').getByRole('textbox', { name: 'Wypadkowa z Twojego rysunku' }).fill('4,9');
  await expect(krok(page, 'bladRysunku').getByRole('row', { name: /^Wypadkowa/ })).toContainText('2%');
  await bezUwag(page, 'wypadkowa, sposób wykreślny');
});

test('siły, które się znoszą: para sił ma moment zamiast wypadkowej', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  await page.getByRole('combobox', { name: 'Metoda', exact: true }).click();
  await page.getByRole('option', { name: 'Wypadkowa układu sił', exact: true }).click();

  for (const zbedna of ['P₄', 'P₃']) {
    await grupa(page, zbedna);
    await page.getByRole('button', { name: `Usuń ${zbedna}` }).click();
  }

  await wpisz(page, 'P₁', { Wartość: '7', 'Kąt α': '0', 'Miejsce x': '0', 'Miejsce y': '0' });
  await wpisz(page, 'P₂', { Wartość: '7', 'Kąt α': '180', 'Miejsce x': '0', 'Miejsce y': '2' });
  await expect(odpowiedz(page)).toHaveText('Para sił 14 kNm');
  await krok(page, 'wykreslnie').locator('h3 button').click();
  await expect(krok(page, 'wykreslnie')).toContainText('Tak wygląda para sił.');
});
