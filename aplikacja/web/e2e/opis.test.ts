import type { Page } from '@playwright/test';
import { koduj } from '@strzemie/edycja/kod';
import { nowaTeczka, policzSily, silySztuki, skrajneStyku, stropHali } from '@strzemie/strop';
import { belkaCiagla, belkaPrzyGranicy } from '../../../pakiety/silnik/testy/belka-przy-granicy.ts';
import { ile, teksty } from './lista.ts';
import { kartki, pozaKartka, poUlozeniu } from './papier.ts';
import { pl } from './silnik.ts';
import { doOpisu, expect, odpowiedz, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const okno = (page: Page) => page.getByRole('dialog', { name: 'Opis' });

async function otworzZeStropu(page: Page): Promise<void> {
  await doOpisu(page);
}

async function otworzOpis(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await otworzZeStropu(page);
  await expect(okno(page).getByRole('heading', { level: 1, name: 'Strop hali' })).toBeVisible();
}

test('opis stropu: pięć pozycji z tym samym układem, siły z góry równe siłom na stykach i kartki A4', async ({ page }) => {
  await otworzOpis(page);
  const strony = okno(page).getByRole('article');
  await expect(strony.getByRole('heading', { level: 1 })).toHaveText(['Strop hali', 'Poz. 1. Płyta stropu', 'Poz. 2. Żebro', 'Poz. 3. Podciąg', 'Poz. 4. Słup', 'Poz. 5. Stopa']);
  await poUlozeniu(page);
  const rozdzialy = [1, 2, 3, 4, 5].flatMap((nr) => ['Geometria', 'Zebranie obciążeń', 'Statyka', 'Nośność', 'Użytkowalność', 'Przyjęte rozwiązanie'].map((tytul, i) => `${nr}.${i + 1}. ${tytul}`));
  const naglowki = (await teksty(strony.getByRole('heading', { level: 2 }), rozdzialy.length)).map((t) => t.replaceAll(/\s+/g, ' '));
  expect(rozdzialy.filter((rozdzial) => !naglowki.some((naglowek) => naglowek.includes(rozdzial))), 'rozdziały, których nie ma w dokumencie').toEqual([]);
  const t = stropHali();
  const { stale, zmienne } = skrajneStyku(silySztuki(policzSily(t), 'zebro')!.dostaje[0]!.sila.zajecia);
  await expect(strony.getByRole('row', { name: /^1 Płyta stropu, stałe z poz\. 1, podpora B/ })).toContainText(pl(stale, 2));
  await expect(strony.getByRole('row', { name: /^2 Płyta stropu, użytkowe/ })).toContainText(pl(zmienne[0]!.max, 2));
  await expect(strony.getByRole('img', { name: 'Zbrojenie płyty w przekroju wzdłuż pasma' })).toBeAttached();
  await expect(strony.getByRole('row', { name: /^1 ⌀8 co 190, dolne/ }).getByRole('cell').nth(2)).toHaveText('108');
  await expect(strony.last()).toContainText('Nie sprawdzono: różnicy osiadań');
  expect(await pozaKartka(strony)).toEqual([]);
  expect(await kartki(page)).toEqual(Array.from({ length: await ile(strony) }, () => ({ szerokosc: 210, wysokosc: 297 })));
});

async function samoZebro(page: Page) {
  await otworzOpis(page);
  const strony = okno(page).getByRole('article');
  await page.getByRole('button', { name: 'Pozycje' }).click();
  for (const nazwa of ['Założenia', 'Poz. 1. Płyta stropu', 'Poz. 3. Podciąg', 'Poz. 4. Słup', 'Poz. 5. Stopa']) await page.getByRole('checkbox', { name: nazwa }).uncheck();
  await expect(strony.getByRole('heading', { level: 1 })).toHaveText(['Poz. 2. Żebro']);

  return strony;
}

test('w opisie zostają tylko wybrane pozycje, a okno się zamyka', async ({ page }) => {
  const strony = await samoZebro(page);
  expect(await pozaKartka(strony)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Zamknij opis' }).click();
  await expect(okno(page)).toHaveCount(0);
});

test('wybrana pozycja ma od razu rachunek, który decyduje, a wszystkie kroki dokładają resztę', async ({ page }) => {
  const strony = await samoZebro(page);
  await expect(strony.getByRole('heading', { name: 'Decyduje: połączenie półki ze środnikiem' })).toBeAttached();
  const wSkrocie = await ile(strony);
  const kroki = strony.locator('[data-krok]');
  const decydujace = await ile(kroki);
  await page.getByRole('button', { name: 'Wszystkie kroki' }).click();
  await ile(kroki, 5 * decydujace);
  await poUlozeniu(page);
  const kartek = await ile(strony);
  expect(kartek).toBeGreaterThan(wSkrocie);
  await expect(strony.filter({ hasText: 'Poz. 2. Żebro' })).toHaveCount(kartek);
  await expect(strony.getByRole('columnheader', { name: 'μeff' })).toHaveCount(1);
  expect(await pozaKartka(strony)).toEqual([]);
});

test('klasa odporności ogniowej: wybrana raz dla stropu, trafia do otuliny każdej pozycji, a za cienka płyta mówi, czego brakuje', async ({ page }) => {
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
  await otworzZeStropu(page);
  const wOgniu = okno(page).getByRole('article').getByRole('row', { name: /^Oś pręta w pożarze/ });
  await expect(wOgniu).toHaveCount(4);
  await expect(wOgniu.first()).toContainText('REI 60, tabl. 5.8. Oś leży 24 mm od powierzchni.');
});

test('płyta po wyrównaniu momentów: obie liczby na ekranie, większy zapas i te same momenty w opisie', async ({ page }) => {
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
  await otworzZeStropu(page);
  await expect(podpory(okno(page).getByRole('article')).getByRole('cell')).toHaveText(['6,19', '5,16', `\u221217%`]);
});

test('opis ma te litery, które wybrano w obliczeniach', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('strzemie-zapis', 'a0'));
  await otworzOpis(page);
  const naglowki = okno(page).getByRole('article').getByRole('columnheader');
  await expect(naglowki.filter({ hasText: /^A0$/ })).toHaveCount(3);
  await expect(naglowki.filter({ hasText: 'μ' })).toHaveCount(0);
});

for (const { nazwa, projekt, stan, naLiscie, slowa } of [
  { nazwa: 'na granicy odrywania', projekt: belkaPrzyGranicy(13), stan: 'policzony', naLiscie: 'na granicy: odrywanie od podpory, 97%', slowa: /na granicy: odrywanie od podpory, 97%/ },
  { nazwa: 'która się odrywa', projekt: belkaCiagla({ przesla: [1.5, 4], b: 300, h: 500, srednica: 20, stale: 15, zmienne: 8, stezona: true }), stan: 'przekroczony', naLiscie: 'nie spełnia: odrywanie od podpory', slowa: /Odrywanie od podpory/ },
]) {
  test(`belka ${nazwa}: lista mówi o tym obok wykorzystania, a zestawienie mieści to na kartce`, async ({ page }) => {
    await page.goto(`/#strop=${await koduj({ ...nowaTeczka('Belka'), elementy: [{ id: 'a', rodzaj: 'belka', projekt }] })}`);
    const wiersz = page.getByRole('region', { name: 'Elementy stropu' }).getByRole('button', { name: /^Belka stropowa/ });
    await expect(wiersz.getByRole('img', { name: stan })).toBeVisible();

    await expect(wiersz).toContainText(naLiscie);
    await expect(odpowiedz(page)).toHaveText(stan === 'policzony' ? 'Belka stropowa wytrzyma' : 'Belka stropowa oderwie się od podpory');
    await otworzZeStropu(page);
    const strony = okno(page).getByRole('article');
    await expect(strony.getByRole('row', { name: /^1 Belka stropowa/ }).first()).toContainText(slowa);
    expect(await pozaKartka(strony)).toEqual([]);
  });
}
