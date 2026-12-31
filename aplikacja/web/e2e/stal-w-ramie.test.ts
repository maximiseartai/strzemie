import type { Locator, Page } from '@playwright/test';
import { elementStaliPreta, skrotPretaStalowego, ustawStalPreta } from '@strzemie/edycja/belka-stalowa';
import { koduj } from '@strzemie/edycja/kod';
import { nazwaPoRoli, ustawProfil } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { wymagane } from '@strzemie/silnik/krotki';
import type { Pret, Uklad } from '@strzemie/uklady';
import { odpowiedzZeSkrotu } from '../src/stal/slowa.ts';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { rysunek } from './rysownik.ts';
import { doOpisu, expect, odpowiedz, otworzSzczegoly, test } from './zaplecze.ts';

const zelbetowa = zbudujZaczatek('rama');

const RAMA = ustawProfil(zelbetowa, new Set(zelbetowa.prety.map((p) => p.id)), 'HEB 240');

const KRATOWNICA = zbudujZaczatek('kratownica');

const pretZwany = (u: Uklad, poczatek: string): Pret => wymagane(u.prety.find((p) => nazwaPoRoli(u, p).startsWith(poczatek)), poczatek);

const [RYGIEL, SLUP] = [pretZwany(RAMA, 'Rygiel'), pretZwany(RAMA, 'Słup')];

function zdanie(u: Uklad, p: Pret): string {
  const element = wymagane(elementStaliPreta(u, p.id) ?? undefined, `pręt ${p.id} ze stali`);

  return odpowiedzZeSkrotu(wymagane(skrotPretaStalowego(u, element.id) ?? undefined, `ocena pręta ${p.id}`), nazwaPoRoli(u, p)).zdanie;
}

const danePreta = (page: Page): Locator => page.getByRole('region', { name: 'Dane pręta' });

const skadLiczba = (page: Page): Locator => page.getByRole('region', { name: 'Skąd ta liczba' });

const doKonstrukcji = (page: Page, u: Uklad): Locator => page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: u.nazwa, exact: true });

async function otworz(page: Page, u: Uklad): Promise<void> {
  await page.goto(`/#konstrukcja=${await koduj(u)}`);
  await expect(rysunek(page)).toBeVisible();
}

async function otworzPret(page: Page, u: Uklad, p: Pret): Promise<void> {
  await otworz(page, u);
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${nazwaPoRoli(u, p)}`) }).click();
  await page.getByRole('button', { name: 'Otwórz obliczenia' }).click();
  await expect(odpowiedz(page)).toHaveText(zdanie(u, p));
}

test('rygiel stalowy otwiera się z ramy tak jak żelbetowy, a liczba z jego obliczeń prowadzi do obciążeń ramy', async ({ page }) => {
  await otworz(page, RAMA);
  await page.getByRole('button', { name: `Otwórz r${nazwaPoRoli(RAMA, RYGIEL).slice(1)}`, exact: true }).click();
  await expect(odpowiedz(page)).toHaveText(zdanie(RAMA, RYGIEL));
  const kroki = page.locator('[data-rozdzial]').filter({ has: page.locator('[aria-expanded="true"]') }).getByRole('listitem');
  await expect(kroki.first()).toBeVisible();
  await bezUwag(page, 'obliczenia pręta stalowego');
  expect(await bledyOdstepow(page)).toEqual([]);

  await page.locator('[data-rozdzial="stal-zginanie"]').getByRole('button').first().click();
  await page.locator('[data-rozdzial="stal-zginanie"]').getByRole('button', { name: /skąd ta liczba$/ }).first().click();
  await skadLiczba(page).getByRole('list').getByRole('button', { name: /^Moment/ }).click();
  await expect(skadLiczba(page).getByRole('list')).toContainText('Wymiary ramy');
  await bezUwag(page, 'droga liczby pręta stalowego');

  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(danePreta(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(rysunek(page)).toBeVisible();
});

test('gatunek stali i to, co trzyma słup z boku, zmienia się przy obliczeniach, a zmiana wraca do ramy i cofa się po kroku', async ({ page }) => {
  await otworzPret(page, RAMA, SLUP);
  await danePreta(page).getByRole('button', { name: /^Stal/ }).click();
  await page.getByRole('combobox', { name: 'Gatunek' }).click();
  await page.getByRole('option', { name: 'S355' }).click();
  const mocniejsza = ustawStalPreta(RAMA, [SLUP.id], { gatunek: 'S355' });
  await expect(odpowiedz(page)).toHaveText(zdanie(mocniejsza, SLUP));

  await page.getByRole('group', { name: 'Kto trzyma słup z boku' }).getByRole('button', { name: 'Wszędzie' }).click();
  await expect(odpowiedz(page)).toHaveText(zdanie(ustawStalPreta(mocniejsza, [SLUP.id], { gornyPas: { trzyma: 'plyta' } }), SLUP));
  await otworzSzczegoly(page, 'Norma');
  await expect(page.getByRole('combobox', { name: 'Metoda' })).toBeVisible();
  await bezUwag(page, 'założenia pręta stalowego');

  await page.keyboard.press('ControlOrMeta+z');
  await expect(odpowiedz(page)).toHaveText(zdanie(mocniejsza, SLUP));
  await doKonstrukcji(page, RAMA).click();
  await expect(rysunek(page)).toBeVisible();
  await expect(page.getByText(`${zdanie(mocniejsza, SLUP)}.`)).toBeVisible();
});

test('pręt kratownicy ma obliczenia, a wydruk bierze tylko jego', async ({ page }) => {
  const [p] = KRATOWNICA.prety;
  const pret = wymagane(p, 'pręt kratownicy');
  await otworzPret(page, KRATOWNICA, pret);
  await expect(page.getByRole('heading', { name: /z boku\?$/ })).toHaveCount(0);
  await doOpisu(page);
  await expect(page.getByRole('dialog')).toContainText(nazwaPoRoli(KRATOWNICA, pret));
  await expect(page.getByRole('dialog')).toContainText('PN-EN 1993-1-1');
});

for (const [width, height] of [[1366, 690], [1280, 640]] as const) {
  test(`w oknie ${width}×${height} odpowiedź, pytanie i dane pręta widać bez przewijania`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await otworzPret(page, RAMA, SLUP);

    for (const co of [odpowiedz(page), page.getByRole('heading', { name: 'Kto trzyma słup z boku?' }), danePreta(page).getByRole('button', { name: /^Profil/ }), danePreta(page).getByRole('button', { name: /^Stal/ })]) {
      await expect(co).toBeInViewport({ ratio: 1 });
    }

    await bezUwag(page);
  });
}
