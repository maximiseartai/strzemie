import { analizuj, type Projekt } from '@strzemie/silnik';
import { policz, sprawdzenie, STARTOWA, szczyt, wytrzyma, zSila } from './silnik.ts';
import { dane, expect, odpowiedz, otworzGrupe, otworzWidok, przeciagnij, test, wpisz, wykres, zapisana } from './zaplecze.ts';
import type { Page } from '@playwright/test';

/** Odpowiedź i wykresy pokazują tę samą belkę. */
async function pokazuje(page: Page, p: Projekt): Promise<void> {
  const { analiza } = policz(p);
  const { sily, ugiecie } = analiza.stany.teraz;
  await expect(odpowiedz(page)).toHaveText(wytrzyma(p));
  await expect(wykres(page, 'Moment zginający')).toHaveAccessibleName(new RegExp(szczyt(analiza, sily.M, 'kNm')));
  await expect(wykres(page, 'Siła poprzeczna')).toHaveAccessibleName(new RegExp(szczyt(analiza, sily.V, 'kN')));
  await expect(wykres(page, 'Ugięcie')).toHaveAccessibleName(new RegExp(szczyt(analiza, ugiecie, 'mm')));
}

test('wpisana siła zmienia odpowiedź i wykresy, a cofnięcie i ponowienie do nich wraca', async ({ page }) => {
  await page.goto('/');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '12');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
  await otworzWidok(page, 'Wykresy');
  await pokazuje(page, zSila({ P: 12 }));
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await pokazuje(page, STARTOWA);
  await page.getByRole('button', { name: /^Ponów/ }).click();
  await pokazuje(page, zSila({ P: 12 }));
});

test('klik w pole i wpisana liczba zastępują starą, a drugi klik pozwala poprawić cyfrę', async ({ page }) => {
  await page.goto('./');
  await otworzGrupe(page, 'Obciążenia');
  const pole = page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' });
  await expect(pole).toHaveValue('30');
  await pole.click();
  await page.keyboard.type('12');
  // W Safari z 30 robiło się tu 1230.
  await expect(pole).toHaveValue('12');
  await pole.click();
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  await expect(pole).toHaveValue('125');
});

test('siła przeciągnięta na bryle liczy się od razu i cofa jednym krokiem', async ({ page, serwer }) => {
  await page.goto('/');
  const sila = page.getByRole('slider', { name: 'Słup na belce, położenie' });
  await expect(sila).toHaveAttribute('data-widoczna');
  await przeciagnij(page, sila, 70, 0);
  await expect(sila).not.toHaveAttribute('aria-valuenow', '2');
  const x = Number(await sila.getAttribute('aria-valuenow'));
  expect(x).toBeGreaterThan(2.1);
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ x })));
  expect((await zapisana(page, serwer)).obciazenia).toEqual(zSila({ x }).obciazenia);
  await otworzWidok(page, 'Wykresy');
  await pokazuje(page, zSila({ x }));
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await pokazuje(page, STARTOWA);
  await expect(page.getByRole('button', { name: /^Cofnij/ })).toBeDisabled();
});

test('na schemacie przeciągnięcie w poziomie przesuwa siłę, a w pionie zmienia jej wartość', async ({ page, serwer }) => {
  await page.goto('/');
  await otworzWidok(page, 'Wykresy');
  const etykieta = page.getByRole('slider', { name: 'Słup na belce, siła, wartość' });
  await przeciagnij(page, etykieta, 0, 40);
  await expect(etykieta).not.toHaveAttribute('aria-valuenow', '30');
  await przeciagnij(page, etykieta, -40, 0);
  const po = await zapisana(page, serwer);
  const sila = po.obciazenia.find((o) => o.id === 'P-1');
  if (sila?.rodzaj !== 'sila') throw new Error('Z belki zniknęła siła.');
  expect(sila.P).not.toBe(30);
  expect(sila.x).toBeLessThan(2);
  expect(analizuj(po).ok).toBe(true);
  await pokazuje(page, zSila({ P: sila.P, x: sila.x }));
});

const potrzebneNaPodwieszenie = (p: Projekt): number => sprawdzenie(policz(p), 'podwieszenie').wartosc;

test('szersze żebro pod belką wymaga mniej strzemion', async ({ page, serwer }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  await dane(page).getByRole('button', { name: /^Słup na belce/ }).click();
  await dane(page).getByRole('button', { name: 'Mimośród i miejsce' }).click();
  await dane(page).getByRole('checkbox', { name: 'Wisi pod belką' }).click();
  await wpisz(dane(page).getByRole('textbox', { name: /^Szerokość żebra/ }), '250');

  const belka = await zapisana(page, serwer);
  const waskie = { ...belka, obciazenia: belka.obciazenia.map((o) => (o.id === 'P-1' ? { ...o, szerokoscZebra_mm: 0 } : o)) };

  expect(belka.obciazenia).toContainEqual(expect.objectContaining({ id: 'P-1', szerokoscZebra_mm: 250 }));
  expect(potrzebneNaPodwieszenie(belka)).toBeLessThan(potrzebneNaPodwieszenie(waskie));
});
