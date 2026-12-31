import type { Page } from '@playwright/test';
import { policzSily, silySztuki, skrajneStyku, stropHali } from '@strzemie/strop';
import { ile } from './lista.ts';
import { kartki, pozaKartka } from './papier.ts';
import { pl } from './silnik.ts';
import { expect, odpowiedz, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const okno = (page: Page) => page.getByRole('dialog', { name: 'Opis' });

async function otworzZeStropu(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) {
    await page.getByRole('button', { name: 'Strop hali' }).click();
    await page.getByRole('menuitem', { name: 'Opis obliczeń' }).click();
  } else await page.getByRole('button', { name: 'Drukuj' }).click();
}

async function otworzOpis(page: Page, isMobile: boolean): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await otworzZeStropu(page, isMobile);
  await expect(okno(page).getByRole('heading', { level: 1, name: 'Strop hali' })).toBeVisible();
}

test('opis stropu: pięć pozycji z tym samym układem, siły z góry równe siłom na stykach i kartki A4', async ({ page, isMobile, browserName }) => {
  await otworzOpis(page, isMobile);
  const strony = okno(page).getByRole('article');
  await expect(strony.getByRole('heading', { level: 1 })).toHaveText(['Strop hali', 'Poz. 1. Płyta stropu', 'Poz. 2. Żebro', 'Poz. 3. Podciąg', 'Poz. 4. Słup', 'Poz. 5. Stopa']);
  for (const nr of [1, 2, 3, 4, 5]) {
    for (const [i, tytul] of ['Geometria', 'Zebranie obciążeń', 'Statyka', 'Nośność', 'Użytkowalność', 'Przyjęte rozwiązanie'].entries()) {
      await expect(strony.getByRole('heading', { level: 2, name: `${nr}.${i + 1}. ${tytul}` }).first()).toBeAttached();
    }
  }
  const t = stropHali();
  const { stale, zmienne } = skrajneStyku(silySztuki(policzSily(t), 'zebro')!.dostaje[0]!.sila.zajecia);
  await expect(strony.getByRole('row', { name: /^1 Płyta stropu, stałe z poz\. 1, podpora B/ })).toContainText(pl(stale, 2));
  await expect(strony.getByRole('row', { name: /^2 Płyta stropu, użytkowe/ })).toContainText(pl(zmienne[0]!.max, 2));
  await expect(strony.getByRole('img', { name: 'Zbrojenie płyty w przekroju wzdłuż pasma' })).toBeAttached();
  await expect(strony.getByRole('row', { name: /^1 ⌀8 co 190, dolne/ }).getByRole('cell').nth(2)).toHaveText('108');
  await expect(strony.last()).toContainText('Nie wiadomo, ile stopa osiądzie');
  expect(await pozaKartka(strony)).toEqual([]);
  if (browserName === 'chromium') expect(await kartki(page)).toEqual(Array.from({ length: await ile(strony) }, () => ({ szerokosc: 210, wysokosc: 297 })));
});

async function samoZebro(page: Page, isMobile: boolean) {
  await otworzOpis(page, isMobile);
  const strony = okno(page).getByRole('article');
  await page.getByRole('button', { name: 'Pozycje' }).click();
  for (const nazwa of ['Założenia', 'Poz. 1. Płyta stropu', 'Poz. 3. Podciąg', 'Poz. 4. Słup', 'Poz. 5. Stopa']) await page.getByRole('checkbox', { name: nazwa }).uncheck();
  await expect(strony.getByRole('heading', { level: 1 })).toHaveText(['Poz. 2. Żebro']);

  return strony;
}

test('w opisie zostają tylko wybrane pozycje, a okno się zamyka', async ({ page, isMobile }) => {
  const strony = await samoZebro(page, isMobile);
  expect(await pozaKartka(strony)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Zamknij opis' }).click();
  await expect(okno(page)).toHaveCount(0);
});

test('pełne kroki dokładają do wybranej pozycji rachunek', async ({ page, isMobile }) => {
  const strony = await samoZebro(page, isMobile);
  const wSkrocie = await ile(strony);
  await expect(strony.locator('.katex')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pełne kroki' }).click();
  await expect(strony.locator('.katex').first()).toBeAttached();
  const kartek = await ile(strony);
  expect(kartek).toBeGreaterThan(wSkrocie);
  await expect(strony.filter({ hasText: 'Poz. 2. Żebro' })).toHaveCount(kartek);
  await expect(strony.getByRole('columnheader', { name: 'μeff' })).toHaveCount(1);
  expect(await pozaKartka(strony)).toEqual([]);
});

test('klasa odporności ogniowej: wybrana raz dla stropu, trafia do otuliny każdej pozycji, a za cienka płyta mówi, czego brakuje', async ({ page, isMobile }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: '3D', exact: true }).click();
  const wybierz = async (klasa: string) => {
    await page.getByRole('combobox', { name: 'Wymagana klasa odporności ogniowej' }).click();
    await page.getByRole('option', { name: klasa, exact: true }).click();
  };
  await page.getByRole('button', { name: /^Odporność ogniowa/ }).click();
  await wybierz('REI 120');
  await expect(odpowiedz(page)).toHaveText('Płyta stropu nie wytrzyma 120 minut pożaru');
  await wybierz('REI 60');
  await expect(odpowiedz(page)).toHaveText('Cały strop spełnia warunki');
  await otworzZeStropu(page, isMobile);
  const wOgniu = okno(page).getByRole('article').getByRole('row', { name: /^Oś pręta w pożarze/ });
  await expect(wOgniu).toHaveCount(4);
  await expect(wOgniu.first()).toContainText('REI 60, tabl. 5.8. Oś leży 24 mm od powierzchni.');
});

test('płyta po wyrównaniu momentów: obie liczby na ekranie, większy zapas i te same momenty w opisie', async ({ page, isMobile }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: '3D', exact: true }).click();
  await page.getByRole('region', { name: 'Elementy stropu' }).getByRole('button', { name: /^Płyta stropu/ }).click();
  await expect(odpowiedz(page)).toHaveText('Płyta stropu wytrzyma, zapas 57%');
  await page.getByRole('button', { name: /^Zbrojenie/ }).click();
  const podpory = (gdzie: Pick<Page, 'getByRole'>) => gdzie.getByRole('row', { name: /^Podpory B i F/ });
  await expect(podpory(page).getByRole('cell')).toHaveText(['6,19', '5,16']);
  await page.getByRole('button', { name: 'Po wyrównaniu' }).click();
  await expect(odpowiedz(page)).toHaveText('Płyta stropu wytrzyma, zapas 91%');
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Strop hali' }).click();
  await otworzZeStropu(page, isMobile);
  await expect(podpory(okno(page).getByRole('article')).getByRole('cell')).toHaveText(['6,19', '5,16', `${'\u2212'}17%`]);
});

test('opis ma te litery, które wybrano w obliczeniach', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('strzemie-zapis', 'a0'));
  await otworzOpis(page, isMobile);
  const naglowki = okno(page).getByRole('article').getByRole('columnheader');
  await expect(naglowki.filter({ hasText: /^A0$/ })).toHaveCount(3);
  await expect(naglowki.filter({ hasText: 'μ' })).toHaveCount(0);
});
