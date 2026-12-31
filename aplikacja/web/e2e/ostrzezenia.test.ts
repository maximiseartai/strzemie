import type { Page } from '@playwright/test';
import type { Uklad } from '@strzemie/uklady';
import { PRZYKLADY } from '../src/przemieszczenia/zadania.ts';
import { dlugosc, pret } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { wymagane } from '@strzemie/silnik/wspolne';
import { jestObok, teksty } from './lista.ts';
import { dane, expect, odpowiedz, otworzGrupe, otworzWidok, test, zMenu } from './zaplecze.ts';

const BEZ_PODPORY = 'węzła nic nie trzyma, więc wymuszony ruch niczego nie zmienia';

function zOsiadaniemWolnegoWezla(uklad: Uklad): Uklad {
  const wolny = wymagane(uklad.wezly.find((w) => !w.podpora), 'węzeł bez podpory');

  return { ...uklad, obciazenia: [...uklad.obciazenia, { id: 'osiadanie', przypadek: wymagane(uklad.przypadki[0], 'schemat').id, rodzaj: 'osiadanie', wezel: wolny.id, ruch: { y: -5 } }] };
}

const zPojazdemWystajacymPozaRygiel = (uklad: Uklad, rygiel: string): Uklad => ({
  ...uklad, obciazenia: [...uklad.obciazenia, { id: 'wozek', nazwa: 'Wózek', przypadek: 'wozek', rodzaj: 'pojazd', przejazd: false, prety: [rygiel], x: dlugosc(uklad, pret(uklad, rygiel)) - 1, osie: [{ dx: 0, P: 20 }, { dx: 3, P: 20 }] }],
  przypadki: [...uklad.przypadki, { id: 'wozek', nazwa: 'Wózek', dzialanie: 'F' }],
});

async function otworzDokument(page: Page, projekt: Uklad): Promise<void> {
  await page.addInitScript((kopia) => {
    if (sessionStorage.getItem('strzemie.roboczy') === null) localStorage.setItem('strzemie.roboczy', kopia);
  }, JSON.stringify({ projekt, zrodlo: null, zapisany: false }));

  await page.goto('/');
}

const ostrzezenia = (page: Page) => page.getByRole('list', { name: 'Ostrzeżenia' });

test('każda metoda, która liczy układ, pokazuje ostrzeżenie rachunku', async ({ page }) => {
  await otworzDokument(page, zOsiadaniemWolnegoWezla(PRZYKLADY.rama.uklad()));
  await zMenu(page, 'Mechanika budowli');

  const lista = page.getByRole('combobox', { name: 'Metoda', exact: true });
  const opcje = page.getByRole('option');
  await lista.click();
  await expect(opcje.last()).toBeVisible();
  const metody = await teksty(opcje);
  await page.keyboard.press('Escape');

  expect(metody.length).toBeGreaterThan(5);

  const wyborUkladu = page.getByRole('combobox', { name: 'Układ', exact: true });
  const zWlasnymiDanymi: { metoda: string; zdanie: string }[] = [];

  for (const metoda of metody) {
    await lista.click();
    await page.getByRole('option', { name: metoda, exact: true }).click();
    await expect(lista).toHaveText(metoda);

    if (await jestObok(lista, wyborUkladu)) await expect(ostrzezenia(page), metoda).toContainText(BEZ_PODPORY);
    else zWlasnymiDanymi.push({ metoda, zdanie: await odpowiedz(page).innerText() });
  }

  expect(zWlasnymiDanymi.map((q) => q.metoda)).toEqual(['Wypadkowa układu sił', 'Układ tarcz', 'Łuk kołowy', 'Płyta kołowa']);

  await wyborUkladu.click();
  await page.getByRole('option', { name: PRZYKLADY.rama.nazwa, exact: true }).click();
  await expect(ostrzezenia(page)).toHaveCount(0);

  for (const { metoda, zdanie } of zWlasnymiDanymi) {
    await lista.click();
    await page.getByRole('option', { name: metoda, exact: true }).click();
    await expect(odpowiedz(page), 'metoda bez wyboru układu nie zależy od układu').toHaveText(zdanie);
  }
});

test('oś pojazdu za końcem rygla to zdanie przy jego polu, a rama i rygiel mają wynik', async ({ page }) => {
  await otworzDokument(page, zPojazdemWystajacymPozaRygiel(zbudujZaczatek('projekt'), 'DE'));
  await expect(odpowiedz(page)).toHaveText(/^Moment do/);
  await expect(ostrzezenia(page)).toHaveCount(0);
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('region', { name: 'Rygle', exact: true }).getByRole('button', { name: /^Rygiel DE, moment nad prawym słupem/ }).click();
  await expect(odpowiedz(page)).toHaveText(/^Rygiel DE/);
  await otworzGrupe(page, 'Obciążenia');
  await dane(page).getByRole('button', { name: /^Wózek/ }).click();
  await expect(dane(page).getByText('Oś 2 stoi 2,00\u202Fm za końcem belki, więc jej nie obciąża.')).toBeVisible();
});
