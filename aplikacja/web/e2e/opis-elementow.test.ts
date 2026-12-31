import type { Page } from '@playwright/test';
import { kartki, pozaKartka } from './papier.ts';
import { doDruku, expect, odpowiedz, test, zMenu } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const okno = (page: Page) => page.getByRole('dialog', { name: 'Opis' });

const strony = (page: Page) => okno(page).getByRole('article');

async function otworzOpis(page: Page, isMobile: boolean, zRysunkiem: boolean): Promise<void> {
  if (isMobile) await zMenu(page, 'Opis obliczeń');
  else if (zRysunkiem) await doDruku(page, 'Opis obliczeń');
  else await page.getByRole('banner').getByRole('button', { name: 'Drukuj' }).click();

  await expect(strony(page).first()).toBeVisible();
}

async function pokazPelneKroki(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Pozycje' }).click();
  await page.getByRole('button', { name: 'Pełne kroki' }).click();
  await page.keyboard.press('Escape');
  await expect(strony(page).locator('.katex').first()).toBeAttached();
}

const ROZDZIALY = ['Geometria', 'Zebranie obciążeń', 'Statyka', 'Nośność', 'Użytkowalność', 'Przyjęte rozwiązanie'] as const;

const ELEMENTY = [
  { karta: 'Słup', pozycja: 'Poz. 1. Słup', rysunek: 'Przekrój słupa', tabela: 'Siły na końcach słupa, obliczeniowe' },
  { karta: 'Stopa', pozycja: 'Poz. 1. Stopa', rysunek: 'Przekrój stopy', tabela: 'Siły ze słupa' },
  { karta: 'Ściana', pozycja: 'Poz. 1. Ściana', rysunek: 'Kratownica w ścianie', tabela: 'Ściągi' },
  { karta: 'Płyta', pozycja: 'Poz. 1. Płyta', rysunek: 'Moment wzdłuż x, kNm na metr', tabela: 'Pręty na zginanie, w miejscu największego momentu' },
] as const;

for (const { karta, pozycja, rysunek, tabela } of ELEMENTY) {
  test(`${karta}: ten sam układ rozdziałów co w stropie i ramie, rysunek, tabela i kartki A4 bez wystającej treści`, async ({ page, isMobile, browserName }) => {
    await page.goto('/');
    await page.getByRole('button', { name: karta, exact: true }).click();
    await expect(odpowiedz(page)).toBeVisible();
    await otworzOpis(page, isMobile, karta !== 'Ściana');
    await expect(strony(page).getByRole('heading', { level: 1, name: pozycja })).toBeAttached();

    for (const [i, tytul] of ROZDZIALY.entries()) await expect(strony(page).getByRole('heading', { level: 2, name: `1.${i + 1}. ${tytul}` }).first()).toBeAttached();
    await expect(strony(page).getByRole('img', { name: rysunek })).toBeAttached();
    await expect(strony(page).getByRole('table', { name: tabela }).first()).toBeAttached();

    for (const razem of [/Przyjęte rozwiązanie/, /^Czego program nie sprawdził/]) await expect(strony(page).last().getByRole('heading', { level: 2, name: razem })).toBeAttached();
    expect(await pozaKartka(strony(page))).toEqual([]);

    if (browserName === 'chromium') expect(new Set((await kartki(page)).map((k) => `${k.szerokosc}x${k.wysokosc}`))).toEqual(new Set(['210x297']));
    await pokazPelneKroki(page);
    expect(await pozaKartka(strony(page))).toEqual([]);
  });
}

test('słup otwarty z ramy drukuje od razu swoją pozycję, a resztę ramy da się dołożyć', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama z projektu', exact: true }).click();
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Obliczenia', exact: true }).click();
  await page.getByRole('region', { name: 'Słupy', exact: true }).getByRole('button', { name: /^Słup BE, N max/ }).click();
  await expect(odpowiedz(page)).toHaveText(/^Słup BE/);

  await doDruku(page, 'Opis obliczeń');
  await expect(strony(page).getByRole('heading', { level: 1 })).toHaveText(['Poz. 2. Słup BE']);
  await expect(strony(page).first()).toContainText('Zbrojenie przykładowe');
  await page.getByRole('button', { name: 'Pozycje' }).click();
  await page.getByRole('checkbox', { name: 'Poz. 1. Rama' }).check();
  await expect(strony(page).getByRole('heading', { level: 1 })).toHaveText(['Poz. 1. Rama', 'Poz. 2. Słup BE']);
});
