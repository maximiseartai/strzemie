import type { Page } from '@playwright/test';
import { ramaWKombinacjach, wczytajDokument, zestawienieRygli, zestawienieStop, type RamaWKombinacjach } from '@strzemie/uklady';
import { ile } from './lista.ts';
import { kartki, pozaKartka } from './papier.ts';
import { pl } from './silnik.ts';
import { expect, menuBelki, odpowiedz, otworzWidok, test, zMenu, type Serwer } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const A4 = { szerokosc: 210, wysokosc: 297 };

const okno = (page: Page) => page.getByRole('dialog', { name: 'Opis' });

const kartkiOpisu = (page: Page) => okno(page).getByRole('article');

async function otworz(page: Page, konstrukcja: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: konstrukcja, exact: true }).click();
  await expect(odpowiedz(page)).toBeVisible();
}

async function otworzOpis(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await zMenu(page, 'Opis obliczeń');
  else await page.getByRole('banner').getByRole('button', { name: 'Drukuj' }).click();

  await expect(kartkiOpisu(page).first()).toBeVisible();
}

async function pokazPelneKroki(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Pozycje' }).click();
  await page.getByRole('button', { name: 'Pełne kroki' }).click();
  await page.keyboard.press('Escape');
  await expect(kartkiOpisu(page).locator('.katex').first()).toBeAttached();
}

async function policzona(page: Page, serwer: Serwer): Promise<RamaWKombinacjach> {
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
  const d = wczytajDokument(await serwer.projekt());

  if (d.rodzaj !== 'uklad') throw new Error('To nie jest rama.');
  const r = ramaWKombinacjach(d.uklad);

  if (!r.ok) throw new Error(r.uwagi[0]!.tresc);

  return r;
}

test('opis ramy: tabele mają siły z obwiedni, każda kombinacja jest rozpisana, a stopa jest pozycją z tymi samymi siłami', async ({ page, isMobile, browserName, serwer }) => {
  await otworz(page, 'Rama z projektu');
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('region', { name: 'Stopy', exact: true }).getByRole('button', { name: /^Otwórz stopę pod słupem A, N max/ }).click();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Rama z projektu' }).click();
  const r = await policzona(page, serwer);
  await otworzOpis(page, isMobile);
  const strony = kartkiOpisu(page);
  await expect(strony.getByRole('heading', { level: 1 })).toHaveText(['Rama z projektu', 'Poz. 1. Rama', 'Poz. 2. Stopa pod słupem A']);

  for (const [i, tytul] of ['Przekroje', 'Obciążenia ze stropów', 'Wymiary wstępne', 'Schematy obciążeń', 'Kombinacje', 'Siły w prętach'].entries()) {
    await expect(strony.getByRole('heading', { level: 2, name: `1.${i + 1}. ${tytul}` }).first()).toBeAttached();
  }

  const rygiel = zestawienieRygli(r).find((w) => w.pret === 'DE')!;
  const wiersz = strony.getByRole('table', { name: 'Rygle, siły obliczeniowe' }).getByRole('row', { name: /^Rygiel DE/ });
  await expect(wiersz.getByRole('cell').nth(1)).toContainText(pl(rygiel.Mmax.wartosc, 1));
  const symbol = (await wiersz.getByRole('cell').nth(1).textContent())!.match(/K\d+/)![0];
  await expect(strony.getByRole('table', { name: 'Kombinacje z tabel' }).getByRole('row', { name: new RegExp(`^${symbol} `) })).toContainText('·STA1 + ');

  const V = Math.max(...zestawienieStop(r).filter((w) => w.wezel === 'A').flatMap((w) => w.zestawy.map((z) => z.sily.V)));
  await expect(strony.getByRole('row', { name: /^Pod słupem A N max/ })).toContainText(pl(V, 1));
  await expect(strony.filter({ hasText: 'Poz. 2. Stopa pod słupem A' }).filter({ hasText: pl(V, 1) }).first()).toBeAttached();
  expect(await pozaKartka(strony)).toEqual([]);

  if (browserName === 'chromium') expect(await kartki(page)).toEqual(Array.from({ length: await ile(strony) }, () => A4));

  await pokazPelneKroki(page);
  expect(await pozaKartka(strony)).toEqual([]);
});

test('kratownica drukuje siły bez zapowiedzi normy betonu, a pusta kartka nie ma czego drukować', async ({ page, isMobile }) => {
  await otworz(page, 'Kratownica');
  await otworzOpis(page, isMobile);
  const strony = kartkiOpisu(page);
  await expect(strony.getByRole('heading', { level: 1, name: 'Poz. 1. Kratownica' })).toBeAttached();
  await expect(strony.first()).toContainText('Obliczenia statyczne, bez sprawdzenia nośności');
  expect(await pozaKartka(strony)).toEqual([]);
  await page.getByRole('button', { name: 'Zamknij opis' }).click();
  await expect(okno(page)).toHaveCount(0);

  await zMenu(page, 'Nowa konstrukcja');
  await page.getByRole('button', { name: 'Narysuj sam' }).click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Drukuj' })).toHaveCount(0);
  await menuBelki(page).click();
  await expect(page.getByRole('menuitem', { name: 'Projekty' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Opis obliczeń' })).toHaveCount(0);
});

test('siatka, osie i znacznik z ekranu nie trafiają na kartkę, a litera węzła stoi na niej raz', async ({ page, isMobile }) => {
  await otworz(page, 'Rama w 3D');
  await page.keyboard.press('r');

  if (isMobile) await page.getByRole('button', { name: 'Więcej o pręcie' }).click();

  await page.getByRole('button', { name: 'Osie konstrukcyjne' }).click();
  await expect(page.locator('[data-siatka]')).toBeAttached();
  await expect(page.locator('[data-osie]')).toBeAttached();
  await expect(page.locator('[data-nazwa]').first()).toBeAttached();
  await otworzOpis(page, isMobile);

  const strony = kartkiOpisu(page);

  await expect(strony.locator('[data-siatka], [data-osie], [data-nazwa], [data-znacznik-osi], [data-zapowiedz], [data-wskazowka]')).toHaveCount(0);

  const litery = await strony.locator('svg[role="img"]').first().locator('text').allTextContents();

  expect(litery.filter((t) => /^[A-H]$/.test(t)).toSorted()).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
});
